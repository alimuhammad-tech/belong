# ADR 0002 | Auth Access Model, Prisma 7 Adapter & Database Pooling

Status: validated in E01 spike (`feat/e01-db-auth-spike`); pending owner merge approval.

## Context
- `ADR 0001` selected Next.js modular monolith, Supabase PostgreSQL/Auth, and Prisma pending an E01 compatibility spike.
- `ARCHITECTURE.md` and `SECURITY.md` require strict separation of routes, services, and repositories; deny-by-default RLS on exposed tables; server-side role & MFA verification; and bounded pooled runtime connections vs. direct migrations.

## Decision
1. **Database & Pooling (`Prisma 7.10.1` + `@prisma/adapter-pg`):**
   - Use `prisma.config.ts` with `DIRECT_URL` (fallback `DATABASE_URL`) for `prisma migrate deploy`.
   - Use a bounded `pg.Pool` (`max: 5`, `connectionTimeoutMillis: 5000`, `idleTimeoutMillis: 10000`) wrapped in `PrismaPg` for runtime queries via `DATABASE_URL` (Supavisor/pooled connection).
2. **Table Exposure & RLS:**
   - Enable Row Level Security (`ENABLE ROW LEVEL SECURITY`) on `profiles`, `addresses`, and `audit_logs` and revoke all grants from `anon` and `authenticated` roles.
   - All commerce/identity reads and writes execute server-side through Next.js route handlers and services.
3. **Auth, Roles & MFA (`@supabase/ssr`):**
   - Authenticate via cookie-backed Supabase SSR sessions (`supabase.auth.getUser()`).
   - Store application roles (`customer` | `admin`) in `profiles.role` (never client-supplied); new profiles default to `customer`.
   - Enforce `emailVerified` (`requireVerifiedUser`) for protected mutations (`S01` / `T01`), and `role === 'admin'` + `aal2` MFA (`requireAdminWithMfa`) for admin routes (`S02` / `T02`).

## Consequences
- Direct browser/PostgREST access to `profiles`, `addresses`, and `audit_logs` is blocked at the database layer.
- Admin provisioning requires explicit out-of-band/seed promotion of `profiles.role` to `admin` plus TOTP MFA enrollment (`aal2`).
- Live Supabase Auth sign-up/MFA/reset E2E verification requires confirming `NEXT_PUBLIC_SUPABASE_ANON_KEY` and test user credentials in Dev Supabase.
