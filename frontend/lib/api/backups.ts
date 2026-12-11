import { apiJson, apiUpload, apiUrl, apiVoid } from "./client";
import type { BackupJob, Paginated, RestoreJob } from "./types";

export function getBackupJobs(): Promise<BackupJob[]> {
  return apiJson<Paginated<BackupJob>>("/api/v1/backups/").then((data) => data.results);
}

export function createBackupJob(): Promise<BackupJob> {
  return apiJson<BackupJob>("/api/v1/backups/", { method: "POST" });
}

export function getBackupJob(id: string): Promise<BackupJob> {
  return apiJson<BackupJob>(`/api/v1/backups/${id}/`);
}

export function deleteBackupJob(id: string): Promise<void> {
  return apiVoid(`/api/v1/backups/${id}/`, { method: "DELETE" });
}

export function getRestoreJobs(): Promise<RestoreJob[]> {
  return apiJson<Paginated<RestoreJob>>("/api/v1/backups/restores/").then((data) => data.results);
}

export function createRestoreJob(backupJobId: string): Promise<RestoreJob> {
  return apiJson<RestoreJob>("/api/v1/backups/restores/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ backup_job_id: backupJobId }),
  });
}

/** Restores from a backup file the admin uploads (e.g. onto a fresh server) rather than one
 * stored server-side (RestoreJobUploadView). `passphrase` is the one the .athar file was
 * downloaded with. Uses apiUpload for real progress. */
export function uploadRestoreArchive(
  file: File,
  passphrase: string,
  onProgress?: (fraction: number) => void,
): Promise<RestoreJob> {
  const formData = new FormData();
  formData.append("archive", file);
  formData.append("passphrase", passphrase);
  return apiUpload<RestoreJob>("/api/v1/backups/restores/upload/", formData, onProgress);
}

export function getRestoreJob(id: string): Promise<RestoreJob> {
  return apiJson<RestoreJob>(`/api/v1/backups/restores/${id}/`);
}

/** Matches backend settings.BACKUP_PASSPHRASE_MIN_LENGTH - the backend
 * enforces it either way, this just lets the form say so up front. */
export const BACKUP_PASSPHRASE_MIN_LENGTH = 12;

/** Downloads a finished backup, encrypted with `passphrase`. The backend checks the passphrase
 * and returns a short-lived link (BackupDownloadLinkCreateView; POST so the passphrase stays out
 * of URLs), which the browser then fetches with a plain GET: its own download bar shows progress,
 * download-manager extensions can take it over, and the file never sits in the page's memory. */
export async function downloadBackupJob(id: string, passphrase: string): Promise<void> {
  const { url } = await apiJson<{ url: string; expires_in: number }>(`/api/v1/backups/${id}/download-link/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ passphrase }),
  });
  // The response is an attachment, so following the link starts a download and the page stays.
  const anchor = document.createElement("a");
  anchor.href = apiUrl(url);
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
