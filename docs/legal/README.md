# Legal and privacy documents (drafts)

> **These are drafts, not legal advice, and they have not been reviewed by a lawyer.** They describe what the code does as of 2026-10-18 so a qualified professional has accurate facts to work from. Do not publish them, or claim compliance with any law, until they have been reviewed for the jurisdictions and business model you actually use.

Anything in `[square brackets]` is a decision or fact only you can supply.

## Documents

| Draft | Purpose |
|---|---|
| [data-inventory.md](data-inventory.md) | Every kind of personal data Athar stores, where, why and how long. Start here: the others derive from it. |
| [privacy-policy.draft.md](privacy-policy.draft.md) | What an operator tells users about their data. |
| [terms-of-service.draft.md](terms-of-service.draft.md) | Acceptable use, accounts, suspension, liability. |
| [data-processing-agreement.draft.md](data-processing-agreement.draft.md) | Only needed if someone *other than the customer organization* operates Athar for it (hosted/SaaS). |
| [data-retention-and-deletion.draft.md](data-retention-and-deletion.draft.md) | What is kept, for how long, and what happens on deletion, including backups. |
| [subprocessors.draft.md](subprocessors.draft.md) | The services that may receive data, depending on how an instance is configured. |
| [../security/incident-response.md](../security/incident-response.md) | How vulnerabilities and incidents are handled. |

## Who is who depends on how Athar is run

Athar is open source and self-hosted. The legal roles differ by deployment, and the documents above need adjusting accordingly:

- **A team runs its own instance.** The team (or its university/club) decides what is collected and why, so it is the *controller*. The Athar project authors are not a party to the processing. The operator publishes the privacy policy and terms; no DPA is needed.
- **Someone hosts Athar for other organizations** (a "hosted Athar" offering). The host is typically a *processor* for each customer organization, which is the controller of its members' data. A DPA, a subprocessor list and a security policy are then expected by customers.
- **Athar's own public sign-up or demo site.** The operator of that site is the controller for its registered users.

## Questions for counsel

1. **Egypt, Personal Data Protection Law No. 151 of 2020:** which provisions apply to your role (controller or processor), whether licences or permits are needed for your processing, and how cross-border transfers are regulated. Hosting outside Egypt does not by itself make processing compliant.
2. **EU GDPR:** does Athar fall within its territorial scope (EU-based users or targeting EU users)? If so: lawful basis per purpose, transparency, data-subject rights, security, breach notification, and controller/processor terms.
3. Other jurisdictions where your users or customers are (UK, US states, Gulf states).
4. Minors: team members may be under 18 or 21 depending on the school; are parental consents or age limits needed?
5. Whether retention periods, especially for backups and audit logs, are acceptable.
6. Whether the confidentiality and privacy-acceptance flow Athar already has (see below) is enough for organizations' own policies.

## What Athar already provides

- **Per-organization policies:** an organization admin can draft and publish a *Privacy policy* and a *Confidentiality agreement* (Settings > Policies); users must accept each published version before using the app. These are the organization's own documents, separate from the drafts here.
- **Self-service data rights:** My Account > Privacy & data lets a user download their data as JSON and delete their account (see [data-retention-and-deletion.draft.md](data-retention-and-deletion.draft.md) for exactly what that removes).
- **Encrypted backups, audit logging, and IP/user-agent scrubbing** after a configurable window (see the data inventory).
