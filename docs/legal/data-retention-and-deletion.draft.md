# Data Retention and Deletion Policy — DRAFT

> **Draft for legal review. Not legal advice; not reviewed by a lawyer.** The periods marked `[ ]` are decisions for the operator and counsel. The behaviours described are what the code does as of 2026-10-18.

## 1. Principles

Keep personal data only as long as needed for the purpose it was collected for; give users a way to remove it; say plainly what removal does and does not reach.

## 2. Retention periods

| Data | Kept | Notes |
|---|---|---|
| Account data (email, name, username, title, picture, preferences) | Until the account is deleted | |
| Content the user wrote | Until the organization deletes it | Author link is removed when the author's account is deleted; the content itself stays |
| Uploaded files | Until deleted by the uploader or an organization admin | Files staged but never attached are removed automatically after 24 hours |
| Audit log: action, item, time | `[indefinitely / N years]` | |
| Audit log: IP address and browser | **90 days** (`AUDIT_IP_RETENTION_DAYS`), then cleared | Cleared immediately for the user when they delete their account |
| Sign-in tokens | Until expiry (7 days by default), or earlier on logout / suspected theft | |
| Backups created by an organization admin | `[N days — operator to define a cleanup rule]` | Backups are not edited after creation (see 4) |
| Error reports (only if error tracking is enabled) | Per the provider's retention `[N days]` | No request bodies, cookies or identity are sent |

## 3. What "delete my account" does

A user can delete their own account in My Account > Privacy & data after confirming their password. Then:

- The account, profile picture, bookmarks, course enrollments and progress, policy acceptances, role assignments and sign-in sessions are **deleted**.
- Content they wrote **stays with the organization** with the author field cleared (it no longer shows their name).
- The **IP address and browser** stored on their audit entries are erased now; the entries (what happened and when) remain, unlinked from them.
- A short audit entry records that an account was deleted, holding the internal user ID only.
- The organization's **only administrator** cannot delete their account until another administrator exists.

Administrators can also remove accounts (block them) and delete content in the app.

## 4. Backups

Backups are encrypted archives of the organization's data. A deletion does **not** alter existing backups, so deleted data can persist in them until each backup is deleted. `[Define: maximum backup age, who deletes old backups, and whether a restore must re-apply recorded deletions.]`

## 5. Organization or subscription ending

`[Define: how long an organization's data is kept after it stops using the service, how it can export it (Settings > Backups), when and how it is deleted, and how deletion is confirmed.]`

## 6. Requests

Users can use the in-app tools or write to [email]; requests are answered within [30] days. Identity is verified by signing in.
