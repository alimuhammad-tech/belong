# BELONG | Agent operating contract
Applies to Antigravity in every session. Read relevant docs before editing. PRD approved rules take precedence; unresolved rules must not be guessed. Report conflicts and request owner approval for scope, architecture, financial rules or destructive changes.

## Execution protocol
1. Identify task ID, acceptance criteria, dependencies and files affected; inspect existing code and git status.
2. Work on one scoped branch; preserve unrelated changes. Propose plan before implementation. Do not install unnecessary dependencies or upgrade unrelated packages.
3. Implement minimal maintainable solution with tests. Keep UI, validation, services and persistence separated. Use strict TypeScript, explicit error handling and server-only secrets. No mock data in production.
4. Run relevant tests, lint, typecheck and build; report exact commands, exit status, failures and untested cases. Never fabricate results or weaken tests to pass.
5. Start a separate review session in Antigravity with task requirements and diff; review security, concurrency, failure paths and regressions. Same-agent review is not independent assurance.
6. Owner approves merge. No direct pushes to main, production deploys, paid provisioning, destructive migrations or live payment calls without explicit approval.

## Non-negotiable rules
Server calculates money in integer paise; never trust client totals or roles. Enforce resource ownership and admin MFA server-side. Use atomic stock reservations, unique idempotency keys, verified payment events and durable retries. No raw card data. No secrets or personal data in logs, commits or prompts. Never disable RLS or authorisation to fix errors. No public caching of private data. Use test credentials and synthetic customer data.

## Completion report
Task ID; changed files; requirement IDs; tests and evidence; security review; migrations and rollback; known limitations; remaining decisions; next recommended task. Update traceability and ADRs when approved. Do not claim production readiness without release evidence.
