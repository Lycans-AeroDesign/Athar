import io
import zipfile
from datetime import timedelta
from unittest import mock

import zstandard
from django.contrib.contenttypes.models import ContentType
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from audit.models import AuditLog
from core import crypto
from core.testing import RoleLoginMixin, create_test_organization
from files.models import StoredFile
from knowledge import services as knowledge_services
from knowledge.models import (
    Answer,
    Article,
    Bookmark,
    Category,
    Collection,
    CollectionItem,
    Component,
    ComponentCategory,
    KnowledgeRelation,
    Project,
    Question,
    RestrictedAccessGrant,
    Sop,
    StorageLocation,
    Tag,
    Visibility,
)
from organization.models import OrganizationSettings
from rbac.models import Role
from training.models import (
    Course,
    CourseCategory,
    CourseEnrollment,
    CourseModule,
    CourseResource,
    LearningObjective,
    Lesson,
    LessonKnowledgeReference,
    LessonProgress,
)

from . import restore, services, tasks
from .models import BackupDownloadLink, BackupJob, RestoreJob

PASSPHRASE = "correct horse battery"


class DownloadHelpers(APITestCase):
    def _auth(self, access_token):
        return {"HTTP_AUTHORIZATION": f"Bearer {access_token}"}

    def _create_link(self, access, job_id, passphrase=PASSPHRASE):
        return self.client.post(
            reverse("backups-download-link", args=[job_id]),
            {"passphrase": passphrase},
            format="json",
            **self._auth(access),
        )

    def _download(self, access, job_id, passphrase=PASSPHRASE) -> bytes:
        response = self._create_link(access, job_id, passphrase)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        response = self.client.get(response.data["url"])
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.getvalue()


class BackupJobTestCase(RoleLoginMixin, DownloadHelpers):
    @classmethod
    def setUpTestData(cls):
        cls.organization = create_test_organization()


class BackupJobPermissionTests(BackupJobTestCase):
    def test_only_organization_manage_can_create_list_or_view(self):
        _, member_access = self._login_with_role("backupmember@example.com", "Member")
        _, admin_access = self._login_with_role("backupadmin@example.com", "Organization Admin")

        response = self.client.post(reverse("backups-list-create"), **self._auth(member_access))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.get(reverse("backups-list-create"), **self._auth(member_access))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.post(reverse("backups-list-create"), **self._auth(admin_access))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        job_id = response.data["id"]

        response = self.client.get(reverse("backups-detail", args=[job_id]), **self._auth(member_access))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self._create_link(member_access, job_id)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        job = BackupJob.objects.get(pk=job_id)
        if job.archive:
            job.archive.delete(save=False)


class BackupJobCrossOrgIsolationTests(RoleLoginMixin, DownloadHelpers):
    @classmethod
    def setUpTestData(cls):
        cls.org_a = create_test_organization(name="Backup Org A")
        cls.org_b = create_test_organization(name="Backup Org B")

    def test_admin_cannot_see_or_download_another_orgs_backup_job(self):
        _, a_admin_access = self._login_with_role("a-backupadmin@example.com", "Organization Admin", self.org_a)
        _, b_admin_access = self._login_with_role("b-backupadmin@example.com", "Organization Admin", self.org_b)

        response = self.client.post(reverse("backups-list-create"), **self._auth(a_admin_access))
        job_id = response.data["id"]

        response = self.client.get(reverse("backups-detail", args=[job_id]), **self._auth(b_admin_access))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        response = self._create_link(b_admin_access, job_id)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        response = self.client.get(reverse("backups-list-create"), **self._auth(b_admin_access))
        self.assertEqual(response.data["results"], [])

        job = BackupJob.objects.get(pk=job_id)
        if job.archive:
            job.archive.delete(save=False)


class BackupJobGenerationTests(BackupJobTestCase):
    """CELERY_TASK_ALWAYS_EAGER=True in tests (see config/settings.py) means
    .delay() below actually runs the task inline, synchronously - no real
    broker/worker needed for these."""

    def test_backup_job_runs_and_produces_a_downloadable_archive(self):
        author, author_access = self._login_with_role("backupauthor@example.com", "Subteam Head")
        self.client.post(
            reverse("knowledge-project-list-create"),
            {"name": "Backed Up Project", "description": "..."},
            format="json",
            **self._auth(author_access),
        )

        _, admin_access = self._login_with_role("backupgenadmin@example.com", "Organization Admin")
        response = self.client.post(reverse("backups-list-create"), **self._auth(admin_access))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        job_id = response.data["id"]

        response = self.client.get(reverse("backups-detail", args=[job_id]), **self._auth(admin_access))
        self.assertEqual(response.data["status"], "DONE")
        self.assertTrue(response.data["can_download"])

        job = BackupJob.objects.get(pk=job_id)
        # Stored encrypted with the server key, never as a plaintext zip.
        with job.archive.open("rb") as stored:
            self.assertTrue(crypto.is_encrypted(stored))
            self.assertFalse(crypto.needs_passphrase(stored))

        response = self._create_link(admin_access, job_id, passphrase="too short")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        response = self._create_link(admin_access, job_id)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        response = self.client.get(response.data["url"])
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        archive_bytes = b"".join(response.streaming_content)
        self.assertEqual(int(response["Content-Length"]), len(archive_bytes))
        self.assertFalse(zipfile.is_zipfile(io.BytesIO(archive_bytes)))
        self.assertTrue(crypto.needs_passphrase(io.BytesIO(archive_bytes)))
        plaintext = b"".join(crypto.iter_decrypt(io.BytesIO(archive_bytes), PASSPHRASE))
        self.assertTrue(plaintext.startswith(services.ZSTD_MAGIC))
        decompressed = zstandard.ZstdDecompressor().stream_reader(io.BytesIO(plaintext)).read()
        try:
            with zipfile.ZipFile(io.BytesIO(decompressed)) as zf:
                names = zf.namelist()
                self.assertIn("projects.csv", names)
                self.assertIn("users.csv", names)
                projects_csv = zf.read("projects.csv").decode("utf-8")
                self.assertIn("Backed Up Project", projects_csv)
                users_csv = zf.read("users.csv").decode("utf-8")
                self.assertIn("backupauthor@example.com", users_csv)
        finally:
            if job.archive:
                job.archive.delete(save=False)

    def test_delete_backup_deletes_archive_file_and_row(self):
        admin, admin_access = self._login_with_role("deladmin@example.com", "Organization Admin")
        job = BackupJob.objects.create(
            organization=self.organization,
            requested_by=admin,
            status=BackupJob.Status.DONE,
            archive=SimpleUploadedFile("backup.zip.enc", b"fake-encrypted-bytes"),
        )
        archive_name = job.archive.name
        self.assertTrue(job.archive.storage.exists(archive_name))

        response = self.client.delete(reverse("backups-detail", kwargs={"pk": job.id}), **self._auth(admin_access))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(BackupJob.objects.filter(pk=job.id).exists())
        self.assertFalse(job.archive.storage.exists(archive_name))

    def test_delete_backup_rejects_running_job(self):
        admin, admin_access = self._login_with_role("runadmin@example.com", "Organization Admin")
        job = BackupJob.objects.create(
            organization=self.organization,
            requested_by=admin,
            status=BackupJob.Status.RUNNING,
        )
        response = self.client.delete(reverse("backups-detail", kwargs={"pk": job.id}), **self._auth(admin_access))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(BackupJob.objects.filter(pk=job.id).exists())

    def test_delete_backup_requires_organization_manage_permission(self):
        _, member_access = self._login_with_role("memberdel@example.com", "Member")
        job = BackupJob.objects.create(
            organization=self.organization,
            status=BackupJob.Status.DONE,
        )
        response = self.client.delete(reverse("backups-detail", kwargs={"pk": job.id}), **self._auth(member_access))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class JobLifecycleGuardTests(BackupJobTestCase):
    """A worker killed mid-task left its job RUNNING forever (undeletable), and
    nothing stopped overlapping restores - see services' job lifecycle guards."""

    def _admin(self):
        user, access = self._login_with_role("guardadmin@example.com", "Organization Admin")
        return user, access

    def _age(self, job, hours):
        type(job).objects.filter(pk=job.pk).update(updated_at=timezone.now() - timezone.timedelta(hours=hours))
        job.refresh_from_db()

    def test_interrupted_running_backup_can_be_deleted(self):
        user, access = self._admin()
        job = BackupJob.objects.create(
            organization=self.organization, requested_by=user, status=BackupJob.Status.RUNNING
        )
        url = reverse("backups-detail", args=[job.pk])
        self.assertEqual(self.client.delete(url, **self._auth(access)).status_code, status.HTTP_400_BAD_REQUEST)

        self._age(job, hours=7)
        self.assertEqual(self.client.delete(url, **self._auth(access)).status_code, status.HTTP_204_NO_CONTENT)

    def test_fail_stale_jobs_marks_only_interrupted_jobs_failed(self):
        user, _ = self._admin()
        stale = BackupJob.objects.create(
            organization=self.organization, requested_by=user, status=BackupJob.Status.RUNNING
        )
        fresh = BackupJob.objects.create(
            organization=self.organization, requested_by=user, status=BackupJob.Status.RUNNING
        )
        stale_restore = RestoreJob.objects.create(organization=self.organization, requested_by=user)
        self._age(stale, hours=7)
        self._age(stale_restore, hours=7)

        self.assertEqual(services.fail_stale_jobs(), 2)
        for job in (stale, fresh, stale_restore):
            job.refresh_from_db()
        self.assertEqual(stale.status, BackupJob.Status.FAILED)
        self.assertEqual(stale.error, services.STALE_JOB_ERROR)
        self.assertEqual(stale_restore.status, RestoreJob.Status.FAILED)
        self.assertEqual(fresh.status, BackupJob.Status.RUNNING)

    def test_no_new_job_while_a_restore_is_in_progress(self):
        user, access = self._admin()
        done = BackupJob.objects.create(organization=self.organization, requested_by=user, status=BackupJob.Status.DONE)
        running = RestoreJob.objects.create(
            organization=self.organization, requested_by=user, status=RestoreJob.Status.RUNNING
        )
        restore_url = reverse("backups-restore-list-create")
        response = self.client.post(restore_url, {"backup_job_id": str(done.pk)}, format="json", **self._auth(access))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        response = self.client.post(reverse("backups-list-create"), **self._auth(access))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        # Once that restore is interrupted (stale), it no longer blocks.
        self._age(running, hours=7)
        response = self.client.post(reverse("backups-list-create"), **self._auth(access))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

    def test_no_restore_while_a_backup_is_being_built(self):
        user, access = self._admin()
        done = BackupJob.objects.create(organization=self.organization, requested_by=user, status=BackupJob.Status.DONE)
        BackupJob.objects.create(organization=self.organization, requested_by=user, status=BackupJob.Status.RUNNING)
        response = self.client.post(
            reverse("backups-restore-list-create"), {"backup_job_id": str(done.pk)}, format="json", **self._auth(access)
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_task_skips_a_job_that_is_no_longer_pending(self):
        user, _ = self._admin()
        job = BackupJob.objects.create(
            organization=self.organization, requested_by=user, status=BackupJob.Status.FAILED
        )
        tasks.generate_org_backup(str(job.pk))
        job.refresh_from_db()
        self.assertEqual(job.status, BackupJob.Status.FAILED)
        self.assertFalse(job.archive)


class RestoreJobTests(BackupJobTestCase):
    """CELERY_TASK_ALWAYS_EAGER=True in tests means .delay() below runs both
    the backup and restore tasks inline, synchronously."""

    def _seed_content(self, author):
        tag = Tag.objects.create(organization=self.organization, name="rocket")
        project = Project.objects.create(
            organization=self.organization,
            name="Falcon",
            description="A project",
            created_by=author,
        )
        project.tags.add(tag)
        article = Article.objects.create(
            organization=self.organization,
            title="Restorable Article",
            slug="restorable-article",
            content="Some content",
            author=author,
        )
        article.tags.add(tag)
        Bookmark.objects.create(
            organization=self.organization,
            content_type=ContentType.objects.get_for_model(Article),
            object_id=article.id,
            user=author,
        )
        KnowledgeRelation.objects.create(
            organization=self.organization,
            source_content_type=ContentType.objects.get_for_model(Project),
            source_object_id=project.id,
            target_content_type=ContentType.objects.get_for_model(Article),
            target_object_id=article.id,
            relation_type="RELATED",
            created_by=author,
        )
        return project, article, tag

    def _run_backup(self, admin_access):
        response = self.client.post(reverse("backups-list-create"), **self._auth(admin_access))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        backup_job = BackupJob.objects.get(pk=response.data["id"])
        self.assertEqual(backup_job.status, BackupJob.Status.DONE)
        return backup_job

    def test_restore_round_trips_ids_content_tags_relations_and_bookmarks(self):
        author, _ = self._login_with_role("restoreauthor@example.com", "Subteam Head")
        admin, admin_access = self._login_with_role("restoreadmin@example.com", "Organization Admin")

        project, article, tag = self._seed_content(author)
        article.co_authors.add(admin)
        project_id, article_id, tag_id = project.id, article.id, tag.id

        backup_job = self._run_backup(admin_access)

        # Mutate/delete the originals so restore isn't a no-op check.
        Article.objects.filter(pk=article_id).update(title="Tampered")
        Project.objects.get(pk=project_id).delete()

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        restore_job_id = response.data["id"]

        response = self.client.get(reverse("backups-restore-detail", args=[restore_job_id]), **self._auth(admin_access))
        self.assertEqual(response.data["status"], "DONE")
        self.assertEqual(str(response.data["source_backup_id"]), str(backup_job.id))
        self.assertEqual(response.data["summary"]["created"]["projects"], 1)
        self.assertEqual(response.data["summary"]["created"]["articles"], 1)
        self.assertEqual(response.data["summary"]["orphaned_user_refs"], 0)

        restored_project = Project.objects.get(pk=project_id)
        self.assertEqual(restored_project.name, "Falcon")
        self.assertEqual(restored_project.created_by_id, author.id)
        self.assertEqual(list(restored_project.tags.values_list("id", flat=True)), [tag_id])

        restored_article = Article.objects.get(pk=article_id)
        self.assertEqual(restored_article.title, "Restorable Article")
        self.assertEqual(restored_article.author_id, author.id)
        self.assertEqual(list(restored_article.co_authors.values_list("id", flat=True)), [admin.id])

        self.assertTrue(Bookmark.objects.filter(object_id=article_id, user=author).exists())
        self.assertTrue(
            KnowledgeRelation.objects.filter(source_object_id=project_id, target_object_id=article_id).exists()
        )

    def test_restore_round_trips_collections_items_and_upload_limit(self):
        author, _ = self._login_with_role("collectionauthor@example.com", "Subteam Head")
        admin, admin_access = self._login_with_role("collectionadmin@example.com", "Organization Admin")

        tag = Tag.objects.create(organization=self.organization, name="series")
        category = Category.objects.create(organization=self.organization, name="Analysis", slug="analysis")
        article = Article.objects.create(
            organization=self.organization,
            title="Series Article",
            slug="series-article",
            content="Some content",
            author=author,
        )
        sop = Sop.objects.create(
            organization=self.organization,
            title="Series SOP",
            created_by=author,
            visibility=Visibility.PUBLIC,
        )
        sop.co_authors.add(admin)
        collection = Collection.objects.create(
            organization=self.organization,
            title="Wing Sizing Series",
            slug="wing-sizing-series",
            description="Phase walkthrough",
            mode=Collection.Mode.SERIES,
            content_scope=Collection.ContentScope.MIXED,
            visibility=Visibility.PUBLIC,
            category=category,
            created_by=author,
        )
        collection.tags.add(tag)
        article_item = CollectionItem.objects.create(
            collection=collection,
            content_type=ContentType.objects.get_for_model(Article),
            object_id=article.id,
            order=0,
            phase_title="Phase 1 - 2D",
            note="Open first",
        )
        sop_item = CollectionItem.objects.create(
            collection=collection,
            content_type=ContentType.objects.get_for_model(Sop),
            object_id=sop.id,
            order=1,
            phase_title="Phase 2 - 3D",
        )
        org_settings = OrganizationSettings.load(self.organization)
        org_settings.max_upload_size_mb = 7
        org_settings.save(update_fields=["max_upload_size_mb"])
        collection_id = collection.id

        backup_job = self._run_backup(admin_access)

        # Mutate/delete the originals so restore isn't a no-op check. The SOP
        # died *after* the backup, so the archive still carries it - a restore
        # rebuilds it (full restore semantics) along with its item.
        Sop.objects.get(pk=sop.id).delete()
        Collection.objects.get(pk=collection_id).delete()
        article.title = "Tampered"
        article.save()
        org_settings.max_upload_size_mb = None
        org_settings.save(update_fields=["max_upload_size_mb"])

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        restore_job_id = response.data["id"]

        response = self.client.get(reverse("backups-restore-detail", args=[restore_job_id]), **self._auth(admin_access))
        self.assertEqual(response.data["status"], "DONE")
        self.assertEqual(response.data["summary"]["created"]["collections"], 1)
        self.assertEqual(response.data["summary"]["created"]["collection_items"], 2)

        restored_collection = Collection.objects.get(pk=collection_id)
        self.assertEqual(restored_collection.title, "Wing Sizing Series")
        self.assertEqual(restored_collection.mode, Collection.Mode.SERIES)
        self.assertEqual(restored_collection.content_scope, Collection.ContentScope.MIXED)
        self.assertEqual(list(restored_collection.tags.values_list("id", flat=True)), [tag.id])
        self.assertEqual(restored_collection.created_by_id, author.id)
        self.assertEqual(restored_collection.category_id, category.id)

        # Both membership rows came back with the same ids, order, and labels.
        restored_items = CollectionItem.objects.filter(collection=restored_collection)
        self.assertEqual(list(restored_items.values_list("id", flat=True)), [article_item.id, sop_item.id])
        self.assertEqual([item.order for item in restored_items.order_by("order")], [0, 1])
        self.assertEqual(restored_items[0].phase_title, "Phase 1 - 2D")
        self.assertEqual(restored_items[0].note, "Open first")
        self.assertEqual(restored_items[1].phase_title, "Phase 2 - 3D")

        # The SOP came back with its co-authors, not just its creator.
        self.assertEqual(list(Sop.objects.get(pk=sop.id).co_authors.values_list("id", flat=True)), [admin.id])

        # The per-org upload limit made it into organization_settings.csv and
        # back out of the restore.
        self.assertEqual(OrganizationSettings.load(self.organization).max_upload_size_mb, 7)

    def test_restore_round_trips_training_content_enrollment_and_progress(self):
        author, _ = self._login_with_role("courseauthor@example.com", "Subteam Head")
        learner, _ = self._login_with_role("courselearner@example.com", "Member")
        _, admin_access = self._login_with_role("courseadmin@example.com", "Organization Admin")

        _, article, _ = self._seed_content(author)

        category = CourseCategory.objects.create(organization=self.organization, name="Avionics", slug="avionics")
        course = Course.objects.create(
            organization=self.organization,
            title="Intro to Avionics",
            slug="intro-to-avionics",
            category=category,
            status="PUBLISHED",
            visibility="RESTRICTED",
            author=author,
        )
        # Course grants live in knowledge's RestrictedAccessGrant table but
        # point at a training model - restore has to resolve that content
        # type in the right app.
        RestrictedAccessGrant.objects.create(
            organization=self.organization,
            content_type=ContentType.objects.get_for_model(Course),
            object_id=course.id,
            granted_user=learner,
            granted_by=author,
        )
        module = CourseModule.objects.create(course=course, title="Basics", order=1)
        lesson = Lesson.objects.create(module=module, title="Wiring", order=1)
        LearningObjective.objects.create(lesson=lesson, text="Identify wire gauges", order=1)
        CourseResource.objects.create(
            lesson=lesson,
            title="Reference sheet",
            resource_type=CourseResource.ResourceType.EXTERNAL_LINK,
            provider=CourseResource.Provider.WEBSITE,
            url="https://example.com/wiring",
            created_by=author,
        )
        LessonKnowledgeReference.objects.create(
            lesson=lesson,
            content_type=ContentType.objects.get_for_model(Article),
            object_id=article.id,
            created_by=author,
        )
        enrollment = CourseEnrollment.objects.create(course=course, user=learner, organization=self.organization)
        LessonProgress.objects.create(enrollment=enrollment, lesson=lesson)

        course_id, module_id, lesson_id = course.id, module.id, lesson.id
        enrollment_id = enrollment.id

        backup_job = self._run_backup(admin_access)

        # Wipe the originals so restore isn't a no-op check.
        Course.objects.get(pk=course_id).delete()

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        restore_job_id = response.data["id"]

        response = self.client.get(reverse("backups-restore-detail", args=[restore_job_id]), **self._auth(admin_access))
        self.assertEqual(response.data["status"], "DONE")
        self.assertEqual(response.data["summary"]["created"]["courses"], 1)
        self.assertEqual(response.data["summary"]["created"]["lessons"], 1)
        self.assertEqual(response.data["summary"]["created"]["course_enrollments"], 1)
        self.assertEqual(response.data["summary"]["created"]["lesson_progress"], 1)

        restored_course = Course.objects.get(pk=course_id)
        self.assertEqual(restored_course.title, "Intro to Avionics")
        self.assertEqual(restored_course.category_id, category.id)
        self.assertEqual(restored_course.author_id, author.id)
        self.assertEqual(restored_course.visibility, "RESTRICTED")
        self.assertTrue(
            RestrictedAccessGrant.objects.filter(
                content_type=ContentType.objects.get_for_model(Course), object_id=course_id, granted_user=learner
            ).exists()
        )

        restored_lesson = Lesson.objects.get(pk=lesson_id)
        self.assertEqual(restored_lesson.module_id, module_id)
        self.assertEqual(restored_lesson.objectives.count(), 1)
        self.assertEqual(restored_lesson.resources.count(), 1)

        restored_reference = LessonKnowledgeReference.objects.get(lesson_id=lesson_id)
        self.assertEqual(restored_reference.content_type, ContentType.objects.get_for_model(Article))
        self.assertEqual(restored_reference.object_id, article.id)

        restored_enrollment = CourseEnrollment.objects.get(pk=enrollment_id)
        self.assertEqual(restored_enrollment.user_id, learner.id)
        self.assertEqual(restored_enrollment.course_id, course_id)
        self.assertTrue(LessonProgress.objects.filter(enrollment_id=enrollment_id, lesson_id=lesson_id).exists())

    def _restore_from(self, admin_access, backup_job):
        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        response = self.client.get(
            reverse("backups-restore-detail", args=[response.data["id"]]), **self._auth(admin_access)
        )
        self.assertEqual(response.data["status"], "DONE", response.data)
        return response.data["summary"]

    def _backup_bytes(self, admin_access) -> bytes:
        backup_job = self._run_backup(admin_access)
        return self._download(admin_access, backup_job.id)

    def _upload(self, access, archive_bytes, name="athar-backup.athar", passphrase=PASSPHRASE):
        data = {"archive": SimpleUploadedFile(name, archive_bytes, content_type="application/octet-stream")}
        if passphrase is not None:
            data["passphrase"] = passphrase
        return self.client.post(reverse("backups-restore-upload"), data, format="multipart", **self._auth(access))

    def _login(self, email, password="password123"):
        return self.client.post(reverse("auth-login"), {"email": email, "password": password}, format="json")

    def test_trashed_content_survives_a_backup_round_trip_still_trashed(self):
        author, _ = self._login_with_role("trashbackup@example.com", "Subteam Head")
        _, admin_access = self._login_with_role("trashbackupadmin@example.com", "Organization Admin")
        _, article, _ = self._seed_content(author)
        from knowledge import services as knowledge_services

        knowledge_services.delete_article(article=article, actor=author)
        trashed_at = Article.all_objects.get(pk=article.id).deleted_at

        backup_job = self._run_backup(admin_access)
        self._restore_from(admin_access, backup_job)

        restored = Article.all_objects.get(pk=article.id)
        self.assertEqual(restored.deleted_at, trashed_at)
        self.assertEqual(restored.deleted_by_id, author.id)
        self.assertFalse(Article.objects.filter(pk=article.id).exists())

    def test_restore_brings_back_deleted_members_and_deactivates_newer_ones(self):
        author, _ = self._login_with_role("orphanauthor@example.com", "Subteam Head")
        _, admin_access = self._login_with_role("orphanadmin@example.com", "Organization Admin")
        _, article, _ = self._seed_content(author)
        author_id = author.id
        original_created_at = Article.objects.get(pk=article.id).created_at

        backup_job = self._run_backup(admin_access)
        author.delete()
        newcomer, _ = self._login_with_role("newcomer@example.com", "Member")

        summary = self._restore_from(admin_access, backup_job)
        self.assertEqual(summary["deactivated_users"], 1)

        restored_author = User.objects.get(pk=author_id)
        self.assertTrue(restored_author.is_active)
        self.assertTrue(restored_author.has_permission("project.read"))
        self.assertEqual(Article.objects.get(pk=article.id).author_id, author_id)
        self.assertEqual(Article.objects.get(pk=article.id).created_at, original_created_at)
        # Same password hash as before the backup - logs in unchanged.
        self.assertEqual(self._login("orphanauthor@example.com").status_code, status.HTTP_200_OK)

        newcomer.refresh_from_db()
        self.assertFalse(newcomer.is_active)
        self.assertTrue(User.objects.get(email="orphanadmin@example.com").is_active)

    def test_restore_never_deactivates_a_platform_admin(self):
        _, admin_access = self._login_with_role("keepadmin@example.com", "Organization Admin")
        backup_job = self._run_backup(admin_access)
        # Joined after the backup, so the archive doesn't know them - an
        # ordinary member would be deactivated, a platform admin must not be.
        platform_admin, _ = self._login_with_role("platformadmin@example.com", "Member")
        User.objects.filter(pk=platform_admin.pk).update(is_superuser=True)

        summary = self._restore_from(admin_access, backup_job)

        self.assertEqual(summary["deactivated_users"], 0)
        self.assertTrue(User.objects.get(pk=platform_admin.pk).is_active)

    def test_restore_round_trips_share_link_switch_and_default_upload_limit(self):
        _, admin_access = self._login_with_role("settingsadmin@example.com", "Organization Admin")
        org_settings = OrganizationSettings.load(self.organization)
        org_settings.share_links_enabled = True
        org_settings.max_upload_size_mb = None
        org_settings.save(update_fields=["share_links_enabled", "max_upload_size_mb"])

        backup_job = self._run_backup(admin_access)
        org_settings.share_links_enabled = False
        org_settings.max_upload_size_mb = 3
        org_settings.save(update_fields=["share_links_enabled", "max_upload_size_mb"])

        self._restore_from(admin_access, backup_job)

        restored = OrganizationSettings.load(self.organization)
        self.assertTrue(restored.share_links_enabled)
        # Empty in the archive means "platform default", not "leave it alone".
        self.assertIsNone(restored.max_upload_size_mb)

    def test_backup_skips_a_file_whose_bytes_are_gone_instead_of_failing(self):
        author, _ = self._login_with_role("missingbytes@example.com", "Subteam Head")
        _, admin_access = self._login_with_role("missingbytesadmin@example.com", "Organization Admin")
        lost = StoredFile.objects.create(
            organization=self.organization,
            file=SimpleUploadedFile("lost.pdf", b"gone", content_type="application/pdf"),
            original_filename="lost.pdf",
            content_type="application/pdf",
            size=4,
            uploaded_by=author,
            confirmed_at=timezone.now(),
        )
        kept = StoredFile.objects.create(
            organization=self.organization,
            file=SimpleUploadedFile("kept.pdf", b"here", content_type="application/pdf"),
            original_filename="kept.pdf",
            content_type="application/pdf",
            size=4,
            uploaded_by=author,
            confirmed_at=timezone.now(),
        )
        lost.file.storage.delete(lost.file.name)

        archive_bytes = self._backup_bytes(admin_access)

        plaintext = b"".join(crypto.iter_decrypt(io.BytesIO(archive_bytes), PASSPHRASE))
        decompressed = zstandard.ZstdDecompressor().stream_reader(io.BytesIO(plaintext)).read()
        with zipfile.ZipFile(io.BytesIO(decompressed)) as zf:
            names = zf.namelist()
        self.assertIn(f"files/{kept.id}/kept.pdf", names)
        self.assertNotIn(f"files/{lost.id}/lost.pdf", names)

    def test_restore_nulls_out_references_to_users_missing_from_the_archive(self):
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr(
                "projects.csv",
                "id,name,description,status,visibility,tag_ids,tags,created_by_id,created_by_email,created_at,updated_at\n"
                "6a3b1b5e-1d2a-4c3e-9f00-0000000000bb,Ghost,,ACTIVE,PUBLIC,,,"
                "6a3b1b5e-1d2a-4c3e-9f00-0000000000cc,gone@example.com,,\n",
            )
        archive.seek(0)

        summary = restore.restore_org_backup_archive(self.organization, archive)

        self.assertEqual(summary.orphaned_user_refs, 1)
        self.assertIsNone(Project.objects.get(name="Ghost").created_by_id)

    def test_uploaded_archive_rebuilds_the_organization_on_a_fresh_server(self):
        author, _ = self._login_with_role("dr-author@example.com", "Subteam Head")
        _, admin_access = self._login_with_role("dr-admin@example.com", "Organization Admin")
        project, article, tag = self._seed_content(author)
        archive_bytes = self._backup_bytes(admin_access)

        # "Lose the server": the original organization is gone entirely, and
        # a brand-new one is set up by an admin who isn't in the backup.
        fresh_org = create_test_organization()
        fresh_admin, fresh_access = self._login_with_role("fresh-admin@example.com", "Member", fresh_org)
        Role.objects.get(organization=fresh_org, name="Organization Admin").user_roles.create(user=fresh_admin)
        type(self.organization).objects.filter(pk=self.organization.pk).delete()

        response = self._upload(fresh_access, archive_bytes)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        job = RestoreJob.objects.get(pk=response.data["id"])
        self.assertEqual(job.status, RestoreJob.Status.DONE, job.error)
        self.assertFalse(job.uploaded_archive)  # discarded once used

        restored_author = User.objects.get(email="dr-author@example.com")
        self.assertEqual(restored_author.organization, fresh_org)
        self.assertTrue(restored_author.has_permission("project.read"))
        self.assertEqual(self._login("dr-author@example.com").status_code, status.HTTP_200_OK)
        self.assertEqual(Article.objects.get(pk=article.id).organization, fresh_org)
        self.assertEqual(list(Project.objects.get(pk=project.id).tags.values_list("id", flat=True)), [tag.id])
        # The admin who ran it keeps admin rights even though the backup's
        # roles were restored over theirs.
        fresh_admin.refresh_from_db()
        self.assertTrue(fresh_admin.is_active)
        self.assertTrue(fresh_admin.has_permission("organization.manage"))

    def test_upload_rejects_another_existing_organizations_backup(self):
        _, admin_access = self._login_with_role("xorg-admin@example.com", "Organization Admin")
        archive_bytes = self._backup_bytes(admin_access)
        other_org = create_test_organization()
        _, other_access = self._login_with_role("xorg-other@example.com", "Organization Admin", other_org)

        response = self._upload(other_access, archive_bytes)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(RestoreJob.objects.filter(organization=other_org).exists())

    def test_upload_rejects_a_wrong_passphrase_or_a_tampered_file(self):
        _, admin_access = self._login_with_role("wrongpass-admin@example.com", "Organization Admin")
        archive_bytes = self._backup_bytes(admin_access)

        response = self._upload(admin_access, archive_bytes, passphrase="not the passphrase")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("passphrase", response.data)

        response = self._upload(admin_access, archive_bytes, passphrase=None)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        tampered = bytearray(archive_bytes)
        tampered[-5] ^= 0x01
        response = self._upload(admin_access, bytes(tampered))
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(RestoreJob.objects.exists())

    def test_upload_rejects_an_unencrypted_zip(self):
        _, admin_access = self._login_with_role("legacy-admin@example.com", "Organization Admin")
        backup_job = self._run_backup(admin_access)
        with services.open_decrypted_archive(backup_job.archive) as archive:
            legacy_bytes = archive.read()

        response = self._upload(admin_access, legacy_bytes, name="old-backup.zip", passphrase=None)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("isn't an encrypted Athar backup", str(response.data))
        self.assertFalse(RestoreJob.objects.exists())

    def test_a_stored_unencrypted_archive_fails_to_open(self):
        job = BackupJob.objects.create(
            organization=self.organization,
            status=BackupJob.Status.DONE,
            archive=SimpleUploadedFile("old.zip", b"PK\x03\x04 plaintext"),
        )
        archive = job.archive
        assert archive
        try:
            with self.assertRaises(crypto.DecryptionError):
                with services.open_decrypted_archive(archive):
                    pass
        finally:
            archive.delete(save=False)

    def test_upload_rejects_a_non_backup_file(self):
        _, admin_access = self._login_with_role("junk-admin@example.com", "Organization Admin")
        response = self._upload(admin_access, b"not a zip", name="notes.zip")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(BACKUP_UPLOAD_MAX_SIZE_MB=1)
    def test_upload_rejects_a_compressed_archive_that_expands_too_far(self):
        # A few KB of zstd that expands past 10x the (1 MB) upload cap - must be
        # refused while decompressing, not after writing it all to disk.
        _, admin_access = self._login_with_role("bomb-admin@example.com", "Organization Admin")
        bomb = zstandard.ZstdCompressor(level=19).compress(b"\0" * (11 * 1024 * 1024))
        self.assertLess(len(bomb), 64 * 1024)
        encrypted_bomb = b"".join(crypto.iter_encrypt([bomb], PASSPHRASE))

        response = self._upload(admin_access, encrypted_bomb, name="bomb.athar")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("unreasonable size", str(response.data))
        self.assertFalse(RestoreJob.objects.exists())

    def test_bounded_decompression_stops_at_the_limit(self):
        compressed = zstandard.ZstdCompressor().compress(b"x" * 5000)

        too_small = io.BytesIO()
        with self.assertRaises(services.ArchiveTooLarge):
            services.decompress_zstd_bounded(io.BytesIO(compressed), too_small, max_bytes=1000)
        self.assertLessEqual(len(too_small.getvalue()), 1000)

        exact = io.BytesIO()
        services.decompress_zstd_bounded(io.BytesIO(compressed), exact, max_bytes=5000)
        self.assertEqual(exact.getvalue(), b"x" * 5000)

    def test_upload_requires_organization_manage(self):
        _, member_access = self._login_with_role("upload-member@example.com", "Member")
        response = self._upload(member_access, b"irrelevant")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def _encrypted_archive_for(self, organization_id) -> bytes:
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr("manifest.json", f'{{"organization_id": "{organization_id}", "organization_name": "Old"}}')
            zf.writestr("users.csv", "id,email\n")
        return b"".join(crypto.iter_encrypt([archive.getvalue()], PASSPHRASE))

    def test_upload_of_an_empty_existing_orgs_backup_explains_where_to_restore_it(self):
        # The fresh-server case: the backup is of the seeded default organization,
        # which exists here with no members, and the admin signed up a new team.
        _, admin_access = self._login_with_role("emptysource-admin@example.com", "Organization Admin")
        empty_org = create_test_organization()

        response = self._upload(admin_access, self._encrypted_archive_for(empty_org.id))

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        message = response.data["archive"][0]
        self.assertIn("no members", message)
        self.assertIn(f"bootstrap_admin --email <your email> --organization {empty_org.slug}", message)

    def test_upload_of_an_occupied_other_orgs_backup_is_still_refused_plainly(self):
        _, admin_access = self._login_with_role("occupiedsource-admin@example.com", "Organization Admin")
        other_org = create_test_organization()
        User.objects.create_user(email="occupant@example.com", password="password123", organization=other_org)

        response = self._upload(admin_access, self._encrypted_archive_for(other_org.id))

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data["archive"][0], "This backup belongs to another organization on this server.")

    def test_restore_takes_the_organization_name_from_the_manifest(self):
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr("manifest.json", '{"organization_id": "x", "organization_name": "  Lycans  "}')
        archive.seek(0)

        restore.restore_org_backup_archive(self.organization, archive)

        self.organization.refresh_from_db()
        self.assertEqual(self.organization.name, "Lycans")

    def test_crafted_archive_cannot_reach_into_another_organization(self):
        other_org = create_test_organization()
        other_user = User.objects.create_user(
            email="victim@example.com", password="password123", organization=other_org
        )
        victim_question = Question.objects.create(
            organization=other_org, title="Private", body="...", author=other_user
        )

        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr(
                "answers.csv",
                "id,question_id,body,author_id,author_email,created_at\n"
                f"6a3b1b5e-1d2a-4c3e-9f00-0000000000dd,{victim_question.id},injected,,,\n",
            )
            zf.writestr(
                "knowledge_relations.csv",
                "id,source_type,source_object_id,target_type,target_object_id,relation_type,created_by_id,"
                "created_by_email,created_at\n"
                f"6a3b1b5e-1d2a-4c3e-9f00-0000000000ee,question,{victim_question.id},question,"
                f"{victim_question.id},RELATED,,,\n",
            )
        archive.seek(0)
        restore.restore_org_backup_archive(self.organization, archive)
        self.assertFalse(Answer.objects.filter(question=victim_question).exists())
        self.assertFalse(KnowledgeRelation.objects.filter(source_object_id=victim_question.id).exists())

        # Claiming another organization's member fails the whole restore.
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr(
                "users.csv",
                "id,email,username,first_name,last_name,title,is_active,password,date_joined\n"
                f"{other_user.id},victim@example.com,,,,,True,pbkdf2_sha256$x,\n",
            )
        archive.seek(0)
        with self.assertRaises(restore.RestoreError):
            restore.restore_org_backup_archive(self.organization, archive)
        other_user.refresh_from_db()
        self.assertEqual(other_user.organization, other_org)

    def test_restore_round_trips_component_inventory(self):
        author, _ = self._login_with_role("restoreinv@example.com", "Subteam Head")
        _, admin_access = self._login_with_role("restoreinvadmin@example.com", "Organization Admin")
        drill = knowledge_services.create_component(
            actor=author,
            name="Cordless Drill",
            category=knowledge_services.get_or_create_component_category("Power Tools", actor=author),
            location_name="New Total Tools Box",
            inventory_type=Component.InventoryType.MECHANICAL,
            quantity_available=2,
            unit="each",
            condition=Component.Condition.NEW,
            min_quantity=1,
            inventory_notes="Includes 2x 20V batteries",
            link="https://example.com/drill",
            status="",
        )

        backup_job = self._run_backup(admin_access)
        Component.objects.filter(pk=drill.pk).delete()
        StorageLocation.objects.filter(organization=self.organization).delete()

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        response = self.client.get(
            reverse("backups-restore-detail", args=[response.data["id"]]), **self._auth(admin_access)
        )
        self.assertEqual(response.data["status"], "DONE", response.data)

        restored = Component.objects.get(pk=drill.pk)
        self.assertEqual(restored.category.name, "Power Tools")
        self.assertEqual(restored.location.name, "New Total Tools Box")
        self.assertEqual(restored.inventory_type, Component.InventoryType.MECHANICAL)
        self.assertEqual(restored.quantity_available, 2)
        self.assertEqual(restored.unit, "each")
        self.assertEqual(restored.condition, Component.Condition.NEW)
        self.assertEqual(restored.stock_status, Component.StockStatus.IN_STOCK)
        self.assertEqual(restored.min_quantity, 1)
        self.assertEqual(restored.inventory_notes, "Includes 2x 20V batteries")
        self.assertEqual(restored.link, "https://example.com/drill")
        self.assertEqual(restored.updated_by_id, author.id)

    def test_restore_round_trips_files_and_keeps_them_confirmed(self):
        author, _ = self._login_with_role("restorefiles@example.com", "Subteam Head")
        _, admin_access = self._login_with_role("restorefilesadmin@example.com", "Organization Admin")
        stored_file = StoredFile.objects.create(
            organization=self.organization,
            file=SimpleUploadedFile("spec.pdf", b"pdf-bytes", content_type="application/pdf"),
            original_filename="spec.pdf",
            content_type="application/pdf",
            size=9,
            uploaded_by=author,
            confirmed_at=timezone.now(),
        )

        backup_job = self._run_backup(admin_access)
        # The file still exists at restore time - the common "roll back to
        # last week" case, not just a restore into an empty organization.
        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        response = self.client.get(
            reverse("backups-restore-detail", args=[response.data["id"]]), **self._auth(admin_access)
        )
        self.assertEqual(response.data["status"], "DONE", response.data)

        restored = StoredFile.objects.get(pk=stored_file.pk)
        with restored.file.open("rb") as f:
            self.assertEqual(f.read(), b"pdf-bytes")
        # Otherwise files.services.delete_unconfirmed_files would reclaim
        # every restored file 24h later.
        self.assertIsNotNone(restored.confirmed_at)

    def test_restore_keeps_a_questions_accepted_answer(self):
        author, _ = self._login_with_role("restoreqa@example.com", "Subteam Head")
        _, admin_access = self._login_with_role("restoreqaadmin@example.com", "Organization Admin")
        question = Question.objects.create(
            organization=self.organization, title="Which servo?", body="...", author=author
        )
        answer = Answer.objects.create(question=question, body="The MG996R", author=author)
        Question.objects.filter(pk=question.pk).update(accepted_answer=answer)

        backup_job = self._run_backup(admin_access)
        with services.open_decrypted_archive(backup_job.archive) as archive, zipfile.ZipFile(archive) as zf:
            self.assertIn("policy_acceptances.csv", zf.namelist())
        Question.objects.filter(pk=question.pk).update(accepted_answer=None)

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        response = self.client.get(
            reverse("backups-restore-detail", args=[response.data["id"]]), **self._auth(admin_access)
        )
        self.assertEqual(response.data["status"], "DONE", response.data)
        self.assertEqual(Question.objects.get(pk=question.pk).accepted_answer_id, answer.pk)

    def test_restoring_an_archive_from_before_component_categories_rebuilds_them_by_name(self):
        legacy_components_csv = (
            "id,name,category_id,category,manufacturer,part_number,status,summary,specifications,visibility,"
            "tag_ids,tags,created_by_id,created_by_email,created_at,updated_at\n"
            "6a3b1b5e-1d2a-4c3e-9f00-000000000001,Pixhawk,9d1f0000-0000-0000-0000-00000000abcd,Avionics,Holybro,"
            "PIX6X,CERTIFIED,,[],PUBLIC,,,,,2026-01-01,2026-01-01\n"
        )
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr("components.csv", legacy_components_csv)
        archive.seek(0)

        restore.restore_org_backup_archive(self.organization, archive)

        pixhawk = Component.objects.get(organization=self.organization, name="Pixhawk")
        self.assertEqual(
            pixhawk.category, ComponentCategory.objects.get(organization=self.organization, name="Avionics")
        )
        self.assertEqual(pixhawk.stock_status, "")  # untracked, as it was

    def test_failed_restore_deletes_the_file_bytes_it_wrote(self):
        """The restore's database work rolls back on failure, but files it already
        wrote to storage don't - they used to be left behind with no row."""
        file_id = "7b1e0000-0000-4000-8000-0000000000f1"
        archive = io.BytesIO()
        with zipfile.ZipFile(archive, "w") as zf:
            zf.writestr(
                "files_metadata.csv",
                "id,original_filename,content_type,size,uploaded_by_id,required_permission,confirmed_at\n"
                f"{file_id},notes.txt,text/plain,5,,,2026-01-01T00:00:00Z\n",
            )
            zf.writestr(f"files/{file_id}/notes.txt", b"hello")
        archive.seek(0)

        written = []

        def fail_after_files(ctx, user_rows, files_by_id):
            written.extend((f.file.storage, f.file.name) for f in files_by_id.values())
            raise RuntimeError("simulated failure mid-restore")

        with mock.patch.object(restore, "_restore_profile_pictures", fail_after_files):
            with self.assertRaises(RuntimeError):
                restore.restore_org_backup_archive(self.organization, archive)

        self.assertEqual(len(written), 1)
        storage, name = written[0]
        self.assertFalse(storage.exists(name))
        self.assertFalse(StoredFile.objects.filter(pk=file_id).exists())

    def test_only_organization_manage_can_list_or_create_restores(self):
        author, _ = self._login_with_role("restorepermauthor@example.com", "Subteam Head")
        _, member_access = self._login_with_role("restorepermmember@example.com", "Member")
        _, admin_access = self._login_with_role("restorepermadmin@example.com", "Organization Admin")

        self._seed_content(author)
        backup_job = self._run_backup(admin_access)

        response = self.client.get(reverse("backups-restore-list-create"), **self._auth(member_access))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(member_access),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(backup_job.id)},
            format="json",
            **self._auth(admin_access),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        response = self.client.get(
            reverse("backups-restore-detail", args=[response.data["id"]]), **self._auth(member_access)
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class RestoreJobCrossOrgIsolationTests(RoleLoginMixin, APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.org_a = create_test_organization(name="Restore Org A")
        cls.org_b = create_test_organization(name="Restore Org B")

    def _auth(self, access_token):
        return {"HTTP_AUTHORIZATION": f"Bearer {access_token}"}

    def test_admin_cannot_restore_using_another_orgs_backup_job(self):
        _, a_admin_access = self._login_with_role("a-restoreadmin@example.com", "Organization Admin", self.org_a)
        _, b_admin_access = self._login_with_role("b-restoreadmin@example.com", "Organization Admin", self.org_b)

        response = self.client.post(reverse("backups-list-create"), **self._auth(a_admin_access))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        a_backup_job = BackupJob.objects.get(pk=response.data["id"])

        response = self.client.post(
            reverse("backups-restore-list-create"),
            {"backup_job_id": str(a_backup_job.id)},
            format="json",
            **self._auth(b_admin_access),
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertFalse(RestoreJob.objects.filter(organization=self.org_b).exists())

        if a_backup_job.archive:
            a_backup_job.archive.delete(save=False)


@override_settings(BACKUP_DOWNLOAD_LINK_MAX_USES=3)
class BackupDownloadLinkTests(BackupJobTestCase):
    """The two-step download: an authenticated POST checks the passphrase and
    returns a short-lived link, which a plain GET (no login) then fetches."""

    def setUp(self):
        self.admin, self.admin_access = self._login_with_role("linkadmin@example.com", "Organization Admin")
        response = self.client.post(reverse("backups-list-create"), **self._auth(self.admin_access))
        self.job = BackupJob.objects.get(pk=response.data["id"])
        self.addCleanup(self._delete_archive)

    def _delete_archive(self):
        if self.job.archive:
            self.job.archive.delete(save=False)

    def _url(self):
        response = self._create_link(self.admin_access, self.job.id)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["expires_in"], 120)
        return response.data["url"]

    def test_link_downloads_without_login_and_every_fetch_is_identical(self):
        url = self._url()
        first = self.client.get(url)
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        first_bytes = first.getvalue()
        second_bytes = self.client.get(url).getvalue()

        self.assertEqual(first_bytes, second_bytes)
        self.assertEqual(int(first["Content-Length"]), len(first_bytes))
        self.assertEqual(
            first["Content-Disposition"], f'attachment; filename="backup-{self.job.created_at:%Y-%m-%d}.athar"'
        )
        self.assertEqual(first["Cache-Control"], "no-store")
        self.assertEqual(first["Accept-Ranges"], "none")
        plaintext = b"".join(crypto.iter_decrypt(io.BytesIO(first_bytes), PASSPHRASE))
        self.assertTrue(plaintext.startswith(services.ZSTD_MAGIC))

    def test_link_is_used_up_after_max_uses(self):
        url = self._url()
        for _ in range(3):
            response = self.client.get(url)
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            response.getvalue()
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)

    def test_expired_wrong_or_foreign_ip_links_are_404(self):
        url = self._url()
        self.assertEqual(self.client.get(url, REMOTE_ADDR="203.0.113.9").status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(
            self.client.get(reverse("backups-download-by-link", args=["not-a-real-token"])).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        BackupDownloadLink.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)
        # Failed attempts don't count as uses.
        self.assertEqual(BackupDownloadLink.objects.get().uses, 0)

    def test_link_stops_working_when_its_creator_is_deactivated_or_the_backup_deleted(self):
        url = self._url()
        User.objects.filter(pk=self.admin.pk).update(is_active=False)
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)

        User.objects.filter(pk=self.admin.pk).update(is_active=True)
        url = self._url()
        self.client.delete(reverse("backups-detail", args=[self.job.id]), **self._auth(self.admin_access))
        self.assertFalse(BackupDownloadLink.objects.exists())
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)

    def test_only_a_hash_of_the_token_and_a_sealed_key_are_stored(self):
        url = self._url()
        token = url.rstrip("/").rsplit("/", 1)[-1]
        link = BackupDownloadLink.objects.get()
        self.assertNotEqual(link.token_hash, token)
        self.assertEqual(link.created_by, self.admin)
        self.assertNotIn(PASSPHRASE.encode(), bytes(link.sealed_key) + bytes(link.stream_header))

    def test_creating_and_fetching_are_audited(self):
        url = self._url()
        self.client.get(url).getvalue()
        actions = list(
            AuditLog.objects.filter(action__startswith="backup.download")
            .order_by("created_at", "id")
            .values_list("action", "actor")
        )
        self.assertEqual(actions, [("backup.download_link.create", self.admin.pk), ("backup.download", self.admin.pk)])

    def test_expired_links_are_cleaned_up(self):
        self._url()
        self._url()
        oldest = BackupDownloadLink.objects.order_by("created_at").values_list("pk", flat=True)[:1]
        BackupDownloadLink.objects.filter(pk__in=list(oldest)).update(expires_at=timezone.now() - timedelta(minutes=1))
        self.assertEqual(tasks.delete_expired_download_links(), 1)
        self.assertEqual(BackupDownloadLink.objects.count(), 1)
