# Sub-processors and service providers — DRAFT

> **Draft for legal review. Not legal advice.** Athar itself sends data to **no** third party by default. Which services below apply depends on how the operator configured the instance. Delete the rows that do not apply, fill in the provider, location and what data it receives, and keep this list current.

| Function | Provider `[name]` | Data it can receive | Location | Enabled by |
|---|---|---|---|---|
| Hosting / servers | [e.g. cloud or university server] | Everything stored (database, files, backups) | [country] | Always (the instance runs somewhere) |
| Object storage for uploads (optional) | [e.g. AWS S3, Cloudflare R2, Backblaze B2, MinIO] | Uploaded files and their names | [region] | `AWS_STORAGE_BUCKET_NAME` set |
| Email delivery (optional) | [e.g. Resend, SMTP relay] | Recipient email address and password-reset message content | [region] | `EMAIL_HOST` set |
| Error tracking (optional) | Sentry [SaaS region / self-hosted] | Error and log events; no request bodies, cookies, auth headers or user identity | [region] | `SENTRY_DSN` set |
| Container registry / CI (project infrastructure) | GitHub | Source code and build artifacts, **not** customer data | [US] | Development only |

## Maintaining the list

- Update it **before** enabling a new provider, and give customers notice if a DPA requires it.
- Record for each provider: the agreement in place, security certifications you rely on, and where the data is stored.
- Links in course lessons to YouTube or Google Drive are chosen by content authors and open on those services directly; they are not Athar sub-processors, but the privacy policy should say embedded media can set that service's cookies. `[Counsel to confirm.]`
