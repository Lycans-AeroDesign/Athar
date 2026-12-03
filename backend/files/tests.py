import io
import subprocess
from io import StringIO
from unittest import mock

from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.test import APITestCase

from accounts.models import User
from core.testing import create_test_organization
from rbac.models import Role

from . import services, text_extraction, thumbnails
from .models import StoredFile
from .testing import make_pdf
from .validation import validate_upload


class FileServingTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.organization = create_test_organization()

    def _login_with_role(self, email, role_name):
        user = User.objects.create_user(email=email, password="password123", organization=self.organization)
        Role.objects.get(organization=self.organization, name=role_name).user_roles.create(user=user)
        response = self.client.post(reverse("auth-login"), {"email": email, "password": "password123"}, format="json")
        return response.data["access"]

    def _auth(self, access_token):
        return {"HTTP_AUTHORIZATION": f"Bearer {access_token}"}

    def test_upload_download_delete_lifecycle(self):
        access = self._login_with_role("uploader@example.com", "Member")
        upload = SimpleUploadedFile("note.txt", b"hello world", content_type="text/plain")

        response = self.client.post(
            reverse("files-upload"),
            {"file": upload, "required_permission": "file.read"},
            format="multipart",
            **self._auth(access),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        file_id = response.data["id"]

        download = self.client.get(reverse("files-download", args=[file_id]), **self._auth(access))
        self.assertEqual(download.status_code, status.HTTP_200_OK)
        self.assertEqual(b"".join(download.streaming_content), b"hello world")

        anonymous_download = self.client.get(reverse("files-download", args=[file_id]))
        self.assertEqual(anonymous_download.status_code, status.HTTP_401_UNAUTHORIZED)

        # file.delete is Organization-Admin-only by default (no ownership override) -
        # the uploader's own Member role can't delete it themselves.
        member_delete_attempt = self.client.delete(reverse("files-delete", args=[file_id]), **self._auth(access))
        self.assertEqual(member_delete_attempt.status_code, status.HTTP_403_FORBIDDEN)

        admin_access = self._login_with_role("fileadmin@example.com", "Organization Admin")
        delete = self.client.delete(reverse("files-delete", args=[file_id]), **self._auth(admin_access))
        self.assertEqual(delete.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(StoredFile.objects.filter(pk=file_id).exists())

        missing = self.client.get(reverse("files-download", args=[file_id]), **self._auth(admin_access))
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)

    def test_download_forbidden_without_required_permission(self):
        uploader_access = self._login_with_role("uploader2@example.com", "Member")
        upload = SimpleUploadedFile("secret.txt", b"top secret", content_type="text/plain")
        upload_response = self.client.post(
            reverse("files-upload"),
            {"file": upload, "required_permission": "file.read"},
            format="multipart",
            **self._auth(uploader_access),
        )
        file_id = upload_response.data["id"]

        # Guest only has article.read - not file.read.
        guest_access = self._login_with_role("guest3@example.com", "Guest")
        response = self.client.get(reverse("files-download", args=[file_id]), **self._auth(guest_access))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_upload_rejects_file_over_the_configured_size_limit(self):
        access = self._login_with_role("uploader3@example.com", "Member")
        oversized = SimpleUploadedFile("big.bin", b"x" * (3 * 1024 * 1024), content_type="application/octet-stream")

        with override_settings(MAX_UPLOAD_SIZE_MB=2):
            response = self.client.post(
                reverse("files-upload"),
                {"file": oversized, "required_permission": "file.read"},
                format="multipart",
                **self._auth(access),
            )
        # 413, not 400: the view's Content-Length gate refuses the request
        # before the parser buffers the whole body, and it runs on the same
        # effective limit as the serializer's exact per-file check.
        self.assertEqual(response.status_code, status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)

    def test_org_upload_limit_override_takes_precedence_over_the_platform_default(self):
        from organization.models import OrganizationSettings

        OrganizationSettings.load(self.organization)
        OrganizationSettings.objects.filter(pk=self.organization.pk).update(max_upload_size_mb=2)
        access = self._login_with_role("uploader5@example.com", "Member")
        oversized = SimpleUploadedFile("big.bin", b"x" * (3 * 1024 * 1024), content_type="application/octet-stream")

        # Platform default raised high enough that only the per-org override
        # could reject this upload.
        with override_settings(MAX_UPLOAD_SIZE_MB=5120):
            response = self.client.post(
                reverse("files-upload"),
                {"file": oversized, "required_permission": "file.read"},
                format="multipart",
                **self._auth(access),
            )
        self.assertEqual(response.status_code, status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        self.assertIn("the limit is 2MB", response.data["detail"])

    def test_upload_rejects_unknown_required_permission_codename(self):
        access = self._login_with_role("uploader4@example.com", "Member")
        upload = SimpleUploadedFile("note.txt", b"hello", content_type="text/plain")
        response = self.client.post(
            reverse("files-upload"),
            {"file": upload, "required_permission": "not.a.real.codename"},
            format="multipart",
            **self._auth(access),
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


class UploadValidationTests(SimpleTestCase):
    def _upload(self, name, content, content_type="application/octet-stream"):
        return SimpleUploadedFile(name, content, content_type=content_type)

    def test_valid_png_returns_the_canonical_content_type(self):
        self.assertEqual(validate_upload(self._upload("photo.PNG", PNG_BYTES)), "image/png")

    def test_content_must_match_the_extension(self):
        with self.assertRaisesMessage(ValidationError, "don't match"):
            validate_upload(self._upload("photo.png", b"<html><script>alert(1)</script></html>"))

    def test_pdf_and_office_files_are_checked_by_signature(self):
        self.assertEqual(validate_upload(self._upload("spec.pdf", b"%PDF-1.7\n...")), "application/pdf")
        with self.assertRaises(ValidationError):
            validate_upload(self._upload("spec.pdf", b"not a pdf"))
        validate_upload(self._upload("sheet.xlsx", b"PK\x03\x04rest"))

    def test_text_formats_must_not_contain_binary_bytes(self):
        validate_upload(self._upload("notes.csv", b"a,b\n1,2\n"))
        with self.assertRaises(ValidationError):
            validate_upload(self._upload("notes.csv", b"a,b\x00\x01"))

    def test_active_content_is_always_blocked(self):
        for name in ("page.html", "image.svg", "run.js", "tool.exe", "x.bat", "shell.php"):
            with self.subTest(name=name), self.assertRaisesMessage(ValidationError, "can't be uploaded"):
                validate_upload(self._upload(name, b"x"))

    def test_blocked_types_cannot_be_unlocked_through_the_extra_extensions_setting(self):
        with override_settings(UPLOAD_EXTRA_EXTENSIONS=["html", "svg"]):
            with self.assertRaises(ValidationError):
                validate_upload(self._upload("page.html", b"<html>"))

    def test_unknown_and_missing_extensions_are_rejected(self):
        for name in ("archive.weird", "README"):
            with self.subTest(name=name), self.assertRaises(ValidationError):
                validate_upload(self._upload(name, b"data"))

    def test_extra_extensions_setting_allows_additional_types(self):
        with override_settings(UPLOAD_EXTRA_EXTENSIONS=["foo"]):
            self.assertEqual(validate_upload(self._upload("part.foo", b"data")), "application/octet-stream")

    def test_double_extension_is_judged_by_the_final_one(self):
        with self.assertRaises(ValidationError):
            validate_upload(self._upload("report.pdf.html", b"%PDF-1.7"))


class UploadEndpointValidationTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.organization = create_test_organization()

    def _upload(self, upload):
        user = User.objects.create_user(email="up@example.com", password="password123", organization=self.organization)
        Role.objects.get(organization=self.organization, name="Member").user_roles.create(user=user)
        access = self.client.post(
            reverse("auth-login"), {"email": "up@example.com", "password": "password123"}, format="json"
        ).data["access"]
        return self.client.post(
            reverse("files-upload"), {"file": upload}, format="multipart", HTTP_AUTHORIZATION=f"Bearer {access}"
        )

    def test_client_supplied_content_type_is_ignored(self):
        response = self._upload(SimpleUploadedFile("diagram.png", PNG_BYTES, content_type="text/html"))

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["content_type"], "image/png")

    def test_html_disguised_as_an_image_is_rejected(self):
        response = self._upload(SimpleUploadedFile("diagram.png", b"<html></html>", content_type="image/png"))

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(StoredFile.objects.count(), 0)


class ThumbnailTests(APITestCase):
    """?size= on the download endpoint serves a downscaled WebP of an image,
    generated once and reused, and removed together with the original."""

    @classmethod
    def setUpTestData(cls):
        cls.organization = create_test_organization()

    def setUp(self):
        self.user = User.objects.create_user(
            email="thumbs@example.com", password="password123", organization=self.organization
        )
        Role.objects.get(organization=self.organization, name="Member").user_roles.create(user=self.user)
        self.access = self.client.post(
            reverse("auth-login"), {"email": "thumbs@example.com", "password": "password123"}, format="json"
        ).data["access"]

    def _auth(self):
        return {"HTTP_AUTHORIZATION": f"Bearer {self.access}"}

    def _upload_png(self, width=1200, height=800):
        buffer = io.BytesIO()
        Image.new("RGB", (width, height), (200, 30, 30)).save(buffer, format="PNG")
        upload = SimpleUploadedFile("photo.png", buffer.getvalue(), content_type="image/png")
        response = self.client.post(
            reverse("files-upload"),
            {"file": upload, "required_permission": "file.read"},
            format="multipart",
            **self._auth(),
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return StoredFile.objects.get(pk=response.data["id"])

    def _get(self, stored_file, size):
        return self.client.get(reverse("files-download", args=[stored_file.pk]), {"size": size}, **self._auth())

    def test_sm_and_md_are_downscaled_webp(self):
        stored_file = self._upload_png()
        for size, edge in thumbnails.THUMBNAIL_SIZES.items():
            with self.subTest(size=size):
                response = self._get(stored_file, size)
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response["Content-Type"], "image/webp")
                with Image.open(io.BytesIO(b"".join(response.streaming_content))) as image:
                    self.assertEqual(image.format, "WEBP")
                    self.assertEqual(max(image.size), edge)
                    self.assertAlmostEqual(image.size[0] / image.size[1], 1200 / 800, places=2)
        services.delete_file(stored_file=stored_file, actor=self.user)

    def test_thumbnail_is_generated_once_then_reused(self):
        stored_file = self._upload_png()
        self._get(stored_file, "sm")
        with mock.patch.object(thumbnails, "_render", side_effect=AssertionError("re-rendered")):
            self.assertEqual(self._get(stored_file, "sm").status_code, status.HTTP_200_OK)
        services.delete_file(stored_file=stored_file, actor=self.user)

    def test_deleting_the_file_deletes_its_thumbnails(self):
        stored_file = self._upload_png()
        self._get(stored_file, "sm")
        self._get(stored_file, "md")
        storage = stored_file.file.storage
        names = [thumbnails.thumbnail_name(stored_file, size) for size in thumbnails.THUMBNAIL_SIZES]
        self.assertTrue(all(storage.exists(name) for name in names))
        services.delete_file(stored_file=stored_file, actor=self.user)
        self.assertFalse(any(storage.exists(name) for name in names))

    def test_non_images_and_undecodable_images_fall_back_to_the_original(self):
        upload = SimpleUploadedFile("note.txt", b"hello world", content_type="text/plain")
        text_id = self.client.post(
            reverse("files-upload"),
            {"file": upload, "required_permission": "file.read"},
            format="multipart",
            **self._auth(),
        ).data["id"]
        text_file = StoredFile.objects.get(pk=text_id)
        self.assertEqual(b"".join(self._get(text_file, "sm").streaming_content), b"hello world")

        broken = self._upload_png()
        with mock.patch.object(thumbnails, "_render", side_effect=OSError("truncated")):
            response = self._get(broken, "sm")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "image/png")
        for stored_file in (text_file, broken):
            services.delete_file(stored_file=stored_file, actor=self.user)

    def test_unknown_size_is_a_400_and_permissions_still_apply(self):
        stored_file = self._upload_png(40, 40)
        self.assertEqual(self._get(stored_file, "xl").status_code, status.HTTP_400_BAD_REQUEST)
        anonymous = self.client.get(reverse("files-download", args=[stored_file.pk]), {"size": "sm"})
        self.assertEqual(anonymous.status_code, status.HTTP_401_UNAUTHORIZED)
        services.delete_file(stored_file=stored_file, actor=self.user)

    def test_oversized_source_is_not_decoded(self):
        stored_file = self._upload_png(40, 40)
        with mock.patch.object(thumbnails, "_MAX_SOURCE_PIXELS", 100):
            response = self._get(stored_file, "sm")
        self.assertEqual(response["Content-Type"], "image/png")
        services.delete_file(stored_file=stored_file, actor=self.user)


class TextExtractionTests(SimpleTestCase):
    """The parser runs in a separate, resource-limited process; every way a PDF can
    go wrong ends as a status on the file, never an exception in the caller."""

    def test_extracts_text_from_every_page(self):
        result = text_extraction.extract_pdf_text(make_pdf("Servo torque table", "Battery cell datasheet"))

        self.assertEqual(result.status, "DONE")
        self.assertIn("Servo torque table", result.text)
        self.assertIn("Battery cell datasheet", result.text)

    def test_pdf_without_a_text_layer_is_empty(self):
        self.assertEqual(text_extraction.extract_pdf_text(make_pdf()).status, "EMPTY")

    def test_garbage_and_truncated_files_fail(self):
        self.assertEqual(text_extraction.extract_pdf_text(b"%PDF-1.7 not really").status, "FAILED")
        self.assertEqual(text_extraction.extract_pdf_text(make_pdf("Cut short")[:200]).status, "FAILED")

    def test_password_protected_pdf_is_skipped_not_cracked(self):
        result = text_extraction.extract_pdf_text(make_pdf("Top secret wing loads", password="hunter2"))

        self.assertEqual(result, text_extraction.ExtractionResult("SKIPPED"))

    def test_decompression_bomb_fails(self):
        # ~30 KB on disk, 40 MB once inflated - over the worker's 20 MB per-stream cap.
        bomb = make_pdf(content=b" " * 40_000_000, flate=True)
        self.assertLess(len(bomb), 100_000)

        self.assertEqual(text_extraction.extract_pdf_text(bomb).status, "FAILED")

    @override_settings(FILE_TEXT_MEMORY_MB=16)
    def test_memory_limit_is_enforced_on_the_parser_process(self):
        # 16 MB isn't even enough to start Python: the OS limit kills it, and the
        # caller (this process) is unaffected.
        self.assertEqual(text_extraction.extract_pdf_text(make_pdf("Hello")).status, "FAILED")

    def test_timeout_fails(self):
        with mock.patch.object(subprocess, "run", side_effect=subprocess.TimeoutExpired("python", 60)):
            self.assertEqual(text_extraction.extract_pdf_text(make_pdf("Hello")).status, "FAILED")

    def test_parser_process_does_not_see_server_secrets(self):
        with mock.patch.object(subprocess, "run", wraps=subprocess.run) as run:
            text_extraction.extract_pdf_text(make_pdf("Hello"))

        env = run.call_args.kwargs["env"]
        self.assertNotIn("DATABASE_URL", env)
        self.assertNotIn("SECRET_KEY", env)
        self.assertIn("-I", run.call_args.args[0])

    @override_settings(FILE_TEXT_MAX_CHARS=50)
    def test_text_is_capped(self):
        result = text_extraction.extract_pdf_text(make_pdf("A" * 40, "B" * 40, "C" * 40))

        self.assertEqual(result.status, "DONE")
        self.assertLessEqual(len(result.text), 50)

    @override_settings(FILE_TEXT_MAX_PAGES=1)
    def test_page_cap(self):
        result = text_extraction.extract_pdf_text(make_pdf("First page", "Second page"))

        self.assertIn("First page", result.text)
        self.assertNotIn("Second page", result.text)

    @override_settings(FILE_TEXT_MAX_FILE_MB=0)
    def test_files_over_the_size_cap_are_skipped(self):
        result = text_extraction.extract_text(make_pdf("Hi"), filename="a.pdf", content_type="application/pdf")

        self.assertEqual(result.status, "SKIPPED")

    def test_non_pdf_types_are_skipped(self):
        result = text_extraction.extract_text(b"plain", filename="notes.txt", content_type="text/plain")

        self.assertEqual(result.status, "SKIPPED")

    def test_clean_text_normalizes_arabic_presentation_forms_and_strips_control_chars(self):
        # U+FEDF U+FEE0 is how many PDFs store the shaped Arabic "لل"; NUL can't go
        # into a Postgres text column at all.
        cleaned = text_extraction.clean_text("\ufedf\ufee0\x00 \ufb01le\x07   end\n\n\n\nnext")

        self.assertEqual(cleaned, "\u0644\u0644 file end\n\nnext")


class UploadTextExtractionTests(APITestCase):
    """Uploading only marks a PDF PENDING; the background job extracts it later."""

    @classmethod
    def setUpTestData(cls):
        cls.organization = create_test_organization()

    def setUp(self):
        user = User.objects.create_user(email="pdf@example.com", password="password123", organization=self.organization)
        Role.objects.get(organization=self.organization, name="Member").user_roles.create(user=user)
        self.access = self.client.post(
            reverse("auth-login"), {"email": "pdf@example.com", "password": "password123"}, format="json"
        ).data["access"]

    def _upload(self, name, data):
        response = self.client.post(
            reverse("files-upload"),
            {"file": SimpleUploadedFile(name, data)},
            format="multipart",
            HTTP_AUTHORIZATION=f"Bearer {self.access}",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response

    def test_upload_waits_for_the_background_job(self):
        with mock.patch.object(text_extraction, "extract_pdf_text") as extract:
            response = self._upload("datasheet.pdf", make_pdf("Brushless motor KV rating"))
        extract.assert_not_called()  # never parsed during the request
        stored = StoredFile.objects.get(pk=response.data["id"])
        self.assertEqual(stored.text_status, StoredFile.TextStatus.PENDING)

        from .tasks import extract_pending_file_text

        self.assertEqual(extract_pending_file_text(), 1)

        stored.refresh_from_db()
        self.assertEqual(stored.text_status, StoredFile.TextStatus.DONE)
        self.assertIn("Brushless motor KV rating", stored.extracted_text)
        self.assertIsNotNone(stored.text_extracted_at)

    def test_other_uploads_are_skipped(self):
        response = self._upload("notes.txt", b"just notes")

        self.assertEqual(StoredFile.objects.get(pk=response.data["id"]).text_status, StoredFile.TextStatus.SKIPPED)

    def test_extracted_text_is_not_exposed_by_the_upload_api(self):
        self.assertNotIn("extracted_text", self._upload("a.pdf", make_pdf("Hidden words")).data)


class PendingExtractionJobTests(TestCase):
    """The background job: small batches, oldest first, one parser at a time."""

    @classmethod
    def setUpTestData(cls):
        cls.organization = create_test_organization()

    def _file(self, name, data=None, content_type="application/pdf"):
        data = make_pdf(f"Contents of {name}") if data is None else data
        return StoredFile.objects.create(
            organization=self.organization,
            file=SimpleUploadedFile(name, data),
            original_filename=name,
            content_type=content_type,
            size=len(data),
        )

    def _statuses(self, *files):
        return [StoredFile.objects.get(pk=f.pk).text_status for f in files]

    @override_settings(FILE_TEXT_BATCH_SIZE=2)
    def test_takes_a_small_batch_oldest_first(self):
        files = [self._file(f"{i}.pdf") for i in range(3)]

        self.assertEqual(services.extract_pending_files(), 2)
        self.assertEqual(self._statuses(*files), ["DONE", "DONE", "PENDING"])

        self.assertEqual(services.extract_pending_files(), 1)
        self.assertEqual(services.extract_pending_files(), 0)

    def test_files_are_parsed_one_at_a_time(self):
        self._file("a.pdf")
        self._file("b.pdf")
        running = []

        def fake_extract(data):
            running.append(1)
            self.assertEqual(len(running), 1)
            running.pop()
            return text_extraction.ExtractionResult("DONE", "x")

        with mock.patch.object(text_extraction, "extract_pdf_text", side_effect=fake_extract) as extract:
            services.extract_pending_files()
        self.assertEqual(extract.call_count, 2)

    def test_a_run_does_nothing_while_another_holds_the_lock(self):
        pdf = self._file("locked.pdf")
        from django.db import connections

        # A second connection takes the lock, like a run still going on another worker.
        other = connections.create_connection("default")
        try:
            with other.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_lock(%s)", [services._EXTRACTION_LOCK_KEY])
            self.assertEqual(services.extract_pending_files(), 0)
            self.assertEqual(self._statuses(pdf), ["PENDING"])
            # Released explicitly: closing the connection frees it too, but only once
            # Postgres has torn the session down, which can lag behind the next query.
            with other.cursor() as cursor:
                cursor.execute("SELECT pg_advisory_unlock(%s)", [services._EXTRACTION_LOCK_KEY])
        finally:
            other.close()

        self.assertEqual(services.extract_pending_files(), 1)

    def test_pending_non_pdfs_are_settled_and_failures_not_retried(self):
        txt = self._file("old.txt", b"notes", "text/plain")
        broken = self._file("broken.pdf", b"%PDF-1.7 garbage")

        services.extract_pending_files()
        self.assertEqual(self._statuses(txt, broken), ["SKIPPED", "FAILED"])

        with mock.patch.object(text_extraction, "extract_pdf_text") as extract:
            services.extract_pending_files()
        extract.assert_not_called()

    def test_file_deleted_mid_batch_is_not_resurrected(self):
        pdf = self._file("gone.pdf")

        def delete_then_extract(data):
            StoredFile.objects.filter(pk=pdf.pk).delete()
            return text_extraction.ExtractionResult("DONE", "x")

        with mock.patch.object(text_extraction, "extract_pdf_text", side_effect=delete_then_extract):
            services.extract_pending_files()
        self.assertFalse(StoredFile.objects.filter(pk=pdf.pk).exists())


class ExtractFileTextCommandTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.organization = create_test_organization()

    def _file(self, name, data, content_type):
        return StoredFile.objects.create(
            organization=self.organization,
            file=SimpleUploadedFile(name, data),
            original_filename=name,
            content_type=content_type,
            size=len(data),
        )

    @override_settings(FILE_TEXT_BATCH_SIZE=1)
    def test_now_works_through_every_pending_file(self):
        pdfs = [self._file(f"{i}.pdf", make_pdf(f"Legacy report {i}"), "application/pdf") for i in range(3)]

        call_command("extract_file_text", "--now", stdout=StringIO())

        for pdf in pdfs:
            pdf.refresh_from_db()
            self.assertEqual(pdf.text_status, StoredFile.TextStatus.DONE)

    def test_all_marks_pdfs_for_re_extraction_only(self):
        pdf = self._file("done.pdf", make_pdf("Fresh"), "application/pdf")
        txt = self._file("a.txt", b"x", "text/plain")
        StoredFile.objects.update(text_status=StoredFile.TextStatus.DONE)

        call_command("extract_file_text", "--all", stdout=StringIO())

        pdf.refresh_from_db()
        txt.refresh_from_db()
        self.assertEqual(pdf.text_status, StoredFile.TextStatus.PENDING)
        self.assertEqual(txt.text_status, StoredFile.TextStatus.DONE)
