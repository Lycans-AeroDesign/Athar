# Data inventory

> Draft facts for legal review, not legal advice. Reflects the code as of 2026-10-18. Deployment-specific items are in `[brackets]`.

## Personal data stored

| Data | Where | Purpose | Retention |
|---|---|---|---|
| Email address | `accounts.User.email` | Login, password-reset email, identifying members | Until the account is deleted |
| Password (salted hash only) | `accounts.User.password` | Authentication | Until the account is deleted |
| First/last name, optional username, job title ("role in team") | `accounts.User` | Showing who wrote or owns content | Until the account is deleted or edited |
| Profile picture | `files.StoredFile` via `User.profile_picture` | Display | Deleted with the account |
| Preferences (theme, tour/help seen, list filters), "show my email" flag | `User.preferences`, `User.email_visible` | Personalization; email visibility to other members | Until the account is deleted |
| Roles and permissions | `rbac.UserRole` | Authorization | Until the account is deleted |
| Sign-up / last-login timestamps | `User.date_joined`, `User.last_login` | Account administration | Until the account is deleted |
| Content the user wrote (articles, Q&A, projects, components, failure reports, SOPs, tests, documents, courses) | `knowledge.*`, `training.*` | The product's purpose: team knowledge | Kept by the organization; author link removed when the account is deleted |
| Uploaded files and their names/sizes | `files.StoredFile` + storage `[local disk / S3-compatible]` | Attachments, images | Until deleted by the uploader or organization |
| Bookmarks, course enrollments and progress | `knowledge.Bookmark`, `training.CourseEnrollment`, `LessonProgress` | Personal features | Deleted with the account |
| Policy acceptances (who accepted which version, when) | `policies.PolicyAcceptance` | Proof of acceptance | Deleted with the account |
| Audit log: action, target, time, **IP address, browser (user agent)** | `audit.AuditLog` | Security and accountability | Action/time kept indefinitely; IP and user agent cleared after `AUDIT_IP_RETENTION_DAYS` (default 90) and immediately on account deletion |
| Login/refresh tokens | `token_blacklist.OutstandingToken` | Session management | Until expiry (default 7 days) |
| Invitation codes created by the user | `accounts.InvitationCode` | Onboarding | Creator link removed on account deletion |

## Cookies and browser storage

| Item | Type | Purpose |
|---|---|---|
| `refresh_token` | httpOnly cookie, `Secure` in production | Keeps the user signed in (strictly necessary) |
| `NEXT_LOCALE` | cookie | Remembers the chosen language |
| Theme preference | cookie (1 year) | Remembers light/dark mode |
| Access token | In memory only, never stored | Authorizes API calls |

No advertising or analytics trackers are included in the code.

## Where data goes

- **Database:** PostgreSQL run by the operator.
- **Files:** local disk or an S3-compatible bucket `[provider]`.
- **Email:** only password-reset messages, through the SMTP provider `[provider, or none]`; if no SMTP host is set, nothing is emailed.
- **Error tracking:** only if the operator sets `SENTRY_DSN`; then error reports (no request bodies, cookies, auth headers or user identity) go to Sentry `[region]`.
- **Backups:** organization backups are encrypted; server-stored archives use a server key, downloaded ones a passphrase chosen by the admin.
- **Other third parties:** none by default. Google Drive/YouTube links in course lessons are plain links or embeds chosen by authors.

## Safeguards in the code

- Organization-scoped access on every object lookup, with an automated cross-tenant test over every ID-bearing route.
- Short-lived access tokens, rotating refresh tokens, and revocation of all sessions if a rotated token is replayed.
- Upload allowlist with content checks; downloads are forced to attachments.
- Rate limits on login, registration, refresh and password reset.
- Audit logging of administrative and account actions.

## Gaps to settle before publishing

- No multi-factor authentication yet.
- No self-service export/erasure for *another* person's mentions inside content other people wrote.
- Audit-log `metadata` and target descriptions record titles and names of items (for example the name of a deleted project or file). If content titles contain a person's name, it stays in the log; the log is not scrubbed of this on deletion.
- Backups taken before a deletion still contain the deleted data until they expire `[define backup retention]`.
- Data residency and cross-border transfers depend on where the operator hosts the database, files, email and error tracking.
