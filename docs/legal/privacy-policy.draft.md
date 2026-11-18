# Privacy Policy — DRAFT

> **Draft for legal review. Not legal advice; not reviewed by a lawyer. Do not publish as-is.** Written from the code's behaviour on 2026-10-18; see [data-inventory.md](data-inventory.md). Fill every `[bracket]` and have it checked for the laws that apply to you (for example Egypt's Personal Data Protection Law No. 151 of 2020 and, if in scope, the GDPR).

**Operator:** [legal name of the person/organization running this Athar instance]
**Contact for privacy questions:** [email]
**Last updated:** [date]

## 1. What this covers

Athar is a knowledge-management system for engineering teams. This policy explains what personal data this instance collects about the people who use it, why, who can see it, and what rights you have. [If the instance belongs to an organization such as a school or club, that organization may also publish its own privacy policy and confidentiality agreement inside Athar, which you will be asked to accept; where they differ, explain which one prevails: `[decide]`.]

## 2. Who is responsible

[Choose one and delete the other.]
- *Self-run instance:* [Operator] decides how and why your data is processed and is the data controller.
- *Hosted for an organization:* your organization is the controller; [Operator] processes the data on its behalf under a data processing agreement.

## 3. Data we collect

- **Account data you give us:** email address, password (stored only as a salted hash), and optionally name, username, job title and profile picture.
- **Content you create:** articles, questions and answers, projects, components, failure reports, procedures, tests, documents, course material, and files you upload.
- **Your activity:** bookmarks, course enrollment and progress, which policies you accepted and when, and an audit log of actions you take (what, when, and on what item).
- **Technical data:** the IP address and browser (user agent) of the requests recorded in the audit log, and session tokens needed to keep you signed in.
- **Preferences:** theme, language and a few display settings.

We do not use advertising or analytics trackers. [Confirm for your deployment.]

## 4. Why we use it, and on what basis

| Purpose | Data | Basis `[confirm per jurisdiction]` |
|---|---|---|
| Provide your account and the product | Account data, content, activity | [Contract / legitimate interest / consent] |
| Keep the service secure and investigate abuse | Audit log, IP address, user agent, sessions | [Legitimate interest] |
| Send password-reset emails | Email address | [Contract] |
| Meet legal obligations and respond to lawful requests | As required | [Legal obligation] |
| Improve reliability (error reports, only if enabled) | Technical error details; no request bodies, cookies or identity | [Legitimate interest] |

## 5. Who can see your data

- **Other members of your organization** can see your name or username, job title, profile picture and the content you wrote, subject to the visibility set on that content. Your email is shown to other members only if you turn that on (My Account > Preferences); organization administrators who manage users can always see it.
- **People in other organizations** cannot see your data.
- **Service providers** that host or support this instance (see [subprocessors](subprocessors.draft.md)).
- **Authorities,** where the law requires. [Describe your process.]

We do not sell personal data.

## 6. Where it is stored and transfers

Data is stored in [country/region] on [hosting provider]. [Describe any transfer outside that country, the destination, and the safeguard used. Check Egyptian rules on cross-border transfer and the GDPR transfer rules with counsel.]

## 7. How long we keep it

See [data-retention-and-deletion.draft.md](data-retention-and-deletion.draft.md). In short: account data until you delete your account; the IP address and browser in the audit log for [90] days; backups for [N] days.

## 8. Your rights

In My Account > **Privacy & data** you can:
- **Download your data** as a JSON file.
- **Delete your account.** Content you wrote stays with your organization with your name removed; your bookmarks, progress, sessions and the IP/browser details in your audit entries are removed.

To correct your data, edit your profile. For anything else (objection, restriction, a complaint, access requests the self-service tools don't cover) contact [email]; we will respond within [30] days. You may also complain to [the data-protection authority in your country].

## 9. Security

We use HTTPS, hashed passwords, short-lived sign-in tokens with revocation, organization-level access controls, encrypted backups, rate limiting and audit logging. No system is perfectly secure; to report a vulnerability see `SECURITY.md`. [Describe how users are told about a breach affecting them, and within what time.]

## 10. Children

[Athar is intended for students and teams aged [N] and over. Describe any parental consent or school authorization you require.]

## 11. Changes

We will post changes here and, for material changes, ask you to accept the new version in the app. 
