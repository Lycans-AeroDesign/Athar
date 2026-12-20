# Data Processing Agreement — DRAFT

> **Draft for legal review. Not legal advice; not reviewed by a lawyer.** Only relevant if [Operator] hosts or operates Athar **for** a customer organization (so the customer is the controller and [Operator] is its processor). If each organization runs its own instance, no DPA is needed. The clauses a DPA must contain depend on the law that applies (for example GDPR Article 28, or the corresponding provisions of Egypt's Law No. 151 of 2020); counsel must confirm them.

**Controller (Customer):** [name, address]  **Processor:** [Operator]  **Effective date:** [date]

## 1. Subject, nature and duration

The Processor hosts the Customer's Athar instance and processes the personal data of the Customer's members in order to provide it, for as long as the Customer uses the service and for the deletion period in the [retention policy](data-retention-and-deletion.draft.md).

## 2. Categories of data and data subjects

Data subjects: the Customer's members and anyone whose data members enter into content. Data: as listed in the [data inventory](data-inventory.md).

## 3. Processor obligations

The Processor will:
1. Process personal data only on the Customer's documented instructions (the Customer configures the service; [list any other instructions]).
2. Ensure that persons authorized to process the data are bound by confidentiality.
3. Apply the security measures in section 6.
4. Engage sub-processors only as listed in the [sub-processor list](subprocessors.draft.md), give the Customer [N days] notice of changes, and bind them to equivalent obligations.
5. Help the Customer answer data-subject requests (the service provides self-service export and deletion for users, and administrators can remove accounts and content).
6. Notify the Customer of a personal-data breach without undue delay and within [N hours], with the information it has.
7. Delete or return the Customer's data at the end of the service as described in the retention policy, and certify deletion on request.
8. Make available the information needed to show compliance and allow audits `[scope and frequency]`.

## 4. Customer obligations

The Customer is responsible for having a lawful basis for the processing, for the instructions it gives, and for informing its members.

## 5. International transfers

Data is hosted in [region]. [Describe any transfer and its safeguard.]

## 6. Security measures

HTTPS; salted password hashing; short-lived tokens with revocation and replay detection; organization-level access control with automated cross-tenant tests; role-based permissions; encrypted backups; upload validation; rate limiting; audit logging; dependency, secret and image scanning in CI; [list infrastructure measures: private database network, access controls, patching, monitoring].

## 7. Liability, term and governing law

`[Counsel.]`
