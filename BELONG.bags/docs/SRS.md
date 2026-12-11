# Software requirements | proposed technical baseline
Each requirement must have automated or documented manual evidence.

| ID | Requirement / acceptance condition |
|---|---|
| S01 | Unverified users cannot create checkout orders; verified users can; guest browsing works. |
| S02 | Auth library handles passwords, verification, reset and secure sessions; admin requires MFA and server-side role. |
| S03 | Only published products visible publicly; unique SKU and slug enforced; archive preserves order history. |
| S04 | Stock and preorder capacity cannot go negative under concurrent checkout; reservation expiry is retry-safe. |
| S05 | Cart validates quantities, product status and price; client-supplied totals ignored. |
| S06 | Quote validates PIN, computes each shipment fee, coupon and tax server-side; stale quote requires reconfirmation. |
| S07 | Preorders require online payment; mixed payment restriction pending B01; COD has no surcharge. |
| S08 | Payment confirmation requires authentic provider evidence, matching order, amount, INR and captured status; duplicates harmless. |
| S09 | Orders preserve address, SKU, price, discounts, tax and shipping snapshots; catalogue edits do not alter them. |
| S10 | Shipment items track quantities, independent status and tracking; assigned quantities cannot exceed ordered quantities. |
| S11 | Cancellation races with dispatch safely; refund cannot exceed eligible captured amount; B02 governs shipping refunds. |
| S12 | Customer cannot access another customer's resources; admin actions audited. |
| S13 | Coupon eligibility, limits and redemption concurrency enforced; verified purchase reviews proposed; moderation available. |
| S14 | Email jobs persist and retry without blocking order confirmation; failed jobs visible to owner. |
| S15 | Admin can manage catalogue, inventory, fulfilment, COD remittance, refunds, content and exports without code edits. |
| S16 | Health endpoints expose no secrets; logs redact PII; alerts and recovery tested. |

## Quality targets
LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 at p75; WCAG 2.2 AA target; 99.9% monthly availability objective (not free-tier guarantee); proposed RPO ≤24h and RTO ≤4h, with payment reconciliation and stronger recovery assessed before launch. No unresolved critical/high security findings. Chrome, Safari, Firefox, Edge and mobile coverage. Proposed initial load test: 20 concurrent browsing users and 5 concurrent checkout attempts against staging; revise with traffic estimates. No overselling or duplicate financial effects under any tested load.
