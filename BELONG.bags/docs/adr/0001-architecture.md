# ADR 0001 | Architecture and platform choices
Status: platform choices selected by owner; implementation details proposed.
Context: six-product D2C launch, zero fixed-cost target, long-term reliability, Antigravity-only development.
Decision: modular monolith Next.js/TypeScript on Cloud Run; Supabase PostgreSQL/Auth; Cloudflare DNS/CDN/R2; GitHub CI/CD; Razorpay; UptimeRobot. Prisma, Resend, Docker and scheduled outbox proposed pending compatibility spike.
Alternatives: separate NestJS backend (extra deployment overhead), microservices (unnecessary operational complexity), VPS (higher maintenance), managed commerce (less custom control).
Consequences: simple deployment and transactional core, cross-provider latency/egress and free-tier risk, careful DB pooling and origin protection required. Review before E01 and commercial launch. Record further ADRs for auth access model, payment state machine, backup strategy and hosting configuration after validation.
