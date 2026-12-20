# E09 — Staging, Security, Load & Backup/Restore Checklist (`T17`–`T18`)

## 1. Automated Evidence Completed in Repo

- **Dependency vulnerability scan:** `pnpm audit --prod` — `No known vulnerabilities found`.
- **Secret scan (tracked files):** Verified zero `rzp_live_`, `sk_live_`, `SUPABASE_SERVICE_ROLE_KEY=ey`, or private keys committed.
- **Security headers (`next.config.ts`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security` (`max-age=31536000; includeSubDomains` in production; add `preload` only after all subdomains confirm HTTPS), `X-Robots-Tag: noindex, nofollow` + `Cache-Control: private, no-store` on `/admin/:path*` and `/api/v1/admin/:path*`, `poweredByHeader: false`.
- **CSP Limitation (Tracked for Staging/E10):** `script-src` and `style-src` currently retain `'unsafe-inline'` for Next.js compatibility (`unsafe-eval` disabled in production). Migrate to nonce-based CSP and add Razorpay Checkout (`https://checkout.razorpay.com`) + Supabase `wss://` origins before live payment testing.
- **Production container (`Dockerfile`):** Multi-stage pinned `node:24.18.0-alpine` non-root (`nextjs`, UID/GID `1001`) standalone build with `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` build args and `/api/v1/health/live` healthcheck; hardened `.dockerignore` excludes `.env*`, keys, certs, service accounts, and local DB files.
- **Load test script:** `tests/load/staging-load.js` (`k6`, ramping `20` browsing VUs + `5` API VUs, per-endpoint `p(95)` thresholds, production URL guardrail).
- **Backup reconciliation SQL:** `scripts/verify-restore-reconciliation.sql` (26 tables, financial/COD totals, inventory `allocated + reserved <= on_hand`, preorder cap, refund cap, `belong_runtime` role & RLS posture checks).

## 2. Hosted Staging Steps (Owner / Cloud Console — Not Provisioned Automatically)

1. **Isolated Staging Environment & Supply Chain:**
   - Provision isolated staging Cloud Run service deployed by immutable image digest via GitHub Actions + Workload Identity.
   - Store secrets in Secret Manager; use least-privilege `belong_runtime` for `DATABASE_URL` and `DIRECT_URL` only for migrations.
   - Pass `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` as Docker `--build-arg` values.
2. **Cloudflare Isolation (`admin.` subdomain):**
   - Enforce Strict TLS (`Full (Strict)`) and origin protection.
   - Configure **Cache Bypass** rule for `admin.<domain>/*` and `/api/*`.
   - Enable Cloudflare Access (Zero Trust) on `admin.<domain>` in front of app-level MFA (`aal2`) and verify cookie scoping / `noindex`.
3. **Monitoring & Alerts:**
   - Configure UptimeRobot check on `GET /api/v1/health/ready` (5-min interval, alert on non-200).
   - Monitor HTTP errors, latency, DB connections, stock exceptions, webhook failures, outbox age, refund failures, and cloud billing thresholds.
4. **Backup & Restore Drill (`T17`):**
   - Daily encrypted PostgreSQL export (`pg_dump` + `age`/`gpg`) to private off-site storage (`7 daily + 4 weekly` proposed retention, subject to DPDP/privacy review and key rotation).
   - Restore to an isolated temporary database, execute `scripts/verify-restore-reconciliation.sql`, and verify Supabase `auth` schema, roles/RLS policies, and R2 media dependencies separately (do not assume DB dump covers all).
   - Record measured **RPO** (`<= 24h`) and **RTO** (`<= 4h`), and reconcile totals against Razorpay test dashboard.
5. **Security Verification, Load Test & Rollback Rehearsal (`T18`):**
   - Run staging DAST scan and manual access-control checks (`T02` cross-user/admin/MFA denial).
   - Run `k6 run -e BASE_URL=https://staging.<domain> tests/load/staging-load.js`.
   - Deploy revision N+1, verify `/api/v1/health/ready`, then rehearse instant traffic rollback to revision N (expand-and-contract migrations only; never reverse financial migrations).

## 3. GitHub Actions Staging Workflow (`.github/workflows/deploy-staging.yml`)

Create a GitHub Environment named `staging` (Settings → Environments → `staging`) and configure:

- **Variables (`vars.*`):**
  - `GCP_PROJECT_ID` — Staging Google Cloud project ID
  - `GCP_REGION` — e.g., `asia-south1`
  - `GCP_ARTIFACT_REPO` — Artifact Registry Docker repository name
  - `CLOUD_RUN_SERVICE` — Staging Cloud Run service name
  - `GCP_WIF_PROVIDER` — Workload Identity Provider resource name (`projects/.../providers/...`)
  - `GCP_DEPLOY_SERVICE_ACCOUNT` — Deployer service account email (least privilege: Artifact Registry writer + Cloud Run developer)
  - `NEXT_PUBLIC_SUPABASE_URL` — Staging Supabase project URL
- **Secrets (`secrets.*`):**
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Staging Supabase anon key (passed at build time for browser auth)
- **Runtime secrets (Secret Manager attached to Cloud Run service, never in GitHub build args):**
  - `DATABASE_URL` (`belong_runtime`), `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_ID` (test mode), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `OUTBOX_RUNNER_SECRET`.
- Trigger manually via **Actions → Deploy Staging (Cloud Run) → Run workflow** and type `staging` to confirm.
- Notice: the workflow deploys with `--no-allow-unauthenticated` by default until Cloudflare origin auth/Access is configured. Switch to public ingress only behind Cloudflare strict TLS/WAF/Access rules.
