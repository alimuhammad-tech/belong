# Operations and release runbook | draft
Before deployment: verify provider terms/costs, isolated environment, approved migration, backups, secrets, CI evidence, legal policies (including DPDP data retention/deletion), payment live onboarding, owner UAT. Deploy immutable container revision via GitHub Actions and workload identity; smoke test staging, then approved production revision. Keep previous revision; rollback traffic on regression, and use backward-compatible (expand-and-contract) DB migrations so rolling back app revisions never breaks against a newer schema. Never blindly reverse financial migrations.

Monitor public readiness and uptime, HTTP errors, latency, DB connections, stock exceptions, webhook failures, outbox age, refund failures and billing. Alert owner; define actual thresholds from staging. Daily payment reconciliation compares provider captured/refunded records with internal orders; flag mismatches, never silently overwrite. Review COD remittance separately.

Backup proposal: daily encrypted database export to private off-site storage with restricted credentials, proposed 7 daily + 4 weekly retention subject to privacy/cost review. Verify auth schema, roles, media and restore dependencies; do not assume a database dump covers all. Restore to isolated environment, validate counts and constraints, reconcile provider records, measure RPO/RTO. Test before launch and periodically thereafter. If restore cannot meet targets, block launch or obtain explicit revised risk acceptance.

Incident: owner acknowledges alert, disables checkout if integrity at risk, preserves logs, identifies scope, rolls back or restores safely, reconciles orders/payments, communicates as required, documents root cause and follow-up. Never expose customer data in incident reports.

Ongoing maintenance: schedule quarterly dependency and Node LTS security updates (with automated vulnerability alerts), periodic secret/API-key rotation, and regular backup restore drills.
