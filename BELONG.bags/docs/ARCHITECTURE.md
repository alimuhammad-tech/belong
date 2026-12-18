# System architecture | V1.1 proposed design
Selected platforms: Google Cloud, Supabase, Cloudflare, GitHub, Razorpay, UptimeRobot. Antigravity only for AI coding. Proposed implementation: Next.js full-stack modular monolith, TypeScript, Tailwind, Prisma, Supabase Auth, PostgreSQL, R2, Resend/custom SMTP, Vitest, Playwright, Docker.

```mermaid
flowchart TD
 U[Customer / owner] --> C[Cloudflare DNS / CDN]
 C -->|storefront domain| A[Cloud Run: Next.js storefront + APIs]
 C -->|admin. subdomain| B[Cloud Run: Next.js admin + admin APIs]
 A --> D[Supabase PostgreSQL]
 B --> D
 A --> H[Supabase Auth]
 B --> H
 A --> R[Razorpay]
 A --> M[Cloudflare R2]
 B --> M
 A --> E[Transactional email]
 B --> E
 J[Cloud Scheduler / authenticated job runner] --> A
 G[GitHub Actions / workload identity] --> A
 G --> B
 T[UptimeRobot] --> C
 A --> L[Cloud Logging / Monitoring]
 B --> L
```

## Boundaries
Routes validate inputs and identity; services enforce business rules; repositories perform database operations. Modules: identity, catalogue, inventory, cart, checkout, payments, orders, shipping, marketing, notifications, admin. No direct browser access to commerce tables by default. Supabase Auth is identity source; server verifies session and role. Prisma uses restricted runtime role, separate migration role; do not assume RLS protects privileged connections. Evaluate pooled runtime connection and direct migration connection with actual supported versions.

## Deployment
Cloud Run request-based billing, min instances zero initially, bounded max instances and connection pools. Single Next.js modular monolith codebase serving both the storefront and a dedicated `admin.` subdomain (`admin.<domain>`). Initially, Cloudflare routes `admin.*` to the same Cloud Run service via Next.js host-based routing; as catalog size (600–6,000+ products), staff count, or bulk import/export workloads grow, `admin.*` can be deployed from the same repository as an isolated Cloud Run service with independent scaling, memory, and timeouts. Container stateless; durable jobs in PostgreSQL outbox, invoked by authenticated scheduler; never rely on background work after HTTP response. Secret Manager, Artifact Registry, Cloud Logging. GitHub Actions deploys via workload identity, not static keys. Cloudflare strict TLS, origin-bypass protection, optional Cloudflare Access/Zero Trust on `admin.*`, and strict cache-bypass on `admin.*`, authenticated, and checkout responses. Public immutable media on R2; private backup bucket separate. Select nearby compatible regions and measure latency/egress. Separate dev/staging/prod credentials and data; local staging acceptable until isolated hosted staging is needed.

## Cost and reliability
Target zero fixed monthly spend within allowances, not guaranteed zero bill. Verify current commercial-use terms, regional pricing, billing activation, email limits, scheduler, logs, artifact storage, monitoring and network egress before provisioning. Budget alerts are not hard caps. Supabase Free backup and pausing limitations require explicit risk acceptance, encrypted off-site backups and tested restore; prefer paid database before sustained commercial use. UptimeRobot checks public readiness; cloud monitoring checks errors, job age and payment failures. No uptime SLA assumed.
