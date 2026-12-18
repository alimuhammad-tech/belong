# ADR 0003 | Dedicated Admin Subdomain & Catalog Scale (600–6,000+ Products)

Status: approved architectural direction; implementation begins in E02/E09.

## Context
- `ADR 0001` established a Next.js/TypeScript modular monolith on Cloud Run for the storefront, admin, and APIs.
- While launch starts with an initial product line, the catalog is expected to grow to **600–6,000+ products** (with associated variants/SKUs), bringing heavier admin operations (bulk imports/updates, inventory adjustments, report exports) and potential multi-staff admin usage.
- Maintaining a separate external admin platform or separate codebase would duplicate domain logic (`catalogue`, `inventory`, `orders`, `payments`, `shipping`), Prisma models, and validation schemas.

## Decision
1. **Dedicated `admin.` Subdomain on the Same Modular Monolith:**
   - Expose the custom admin dashboard on a dedicated `admin.` subdomain (e.g., `admin.<domain>`) rather than under the public storefront path.
   - Keep a **single repository and modular monolith** (`src/modules/*`) sharing Prisma, Zod schemas, and domain services.
2. **Two-Phase Cloud Run Routing & Isolation:**
   - **Phase 1 (Initial):** Route `admin.<domain>` to the same Next.js Cloud Run service using host-based routing, with Cloudflare cache-bypass and optional Cloudflare Access / Zero Trust on `admin.*`.
   - **Phase 2 (Scale):** Deploy the same codebase as a dedicated Cloud Run service for `admin.<domain>` so heavy admin operations (bulk CSV imports, large exports) scale independently with their own memory/timeout limits without impacting storefront latency.
3. **Catalog & Query Design for 600–6,000+ Products:**
   - Enforce cursor-based pagination, indexed database search/filtering, and storefront read caching across `catalogue` and `admin` from `E02` onward.

## Consequences
- **Pros:** Clean security/WAF/cache-bypass boundary on `admin.*`, zero duplicated business logic, smooth path to compute isolation on Cloud Run, and no URL migration later.
- **Cons:** Requires host-based routing in Next.js, explicit Supabase Auth cookie/redirect-URL configuration across `admin.` and the storefront domain, and `noindex` enforcement on `admin.*`.
