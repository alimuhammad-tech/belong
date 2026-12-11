# Risk and open-decision register
Owner = business owner unless technical implementation assigned to engineering. All items open at baseline.

| ID | Risk / decision | Severity | Mitigation / gate |
|---|---|---|---|
| R01 | Free DB pausing, backup gaps | High | off-site backup and restore; paid DB with PITR is a hard gate before commercial launch |
| R02 | Cloud usage exceeds zero budget | High | verify plans/terms, quotas, scaling, alerts; owner cost approval |
| R03 | Duplicate/late payment | Critical | idempotency, reconciliation, T08–T10 |
| R04 | Oversell | Critical | atomic allocation, T04–T05 |
| R05 | Account/admin compromise | Critical | MFA, ownership, least privilege, T02 |
| R06 | GST/invoicing B04 | High | qualified tax advice before commercial launch |
| R07 | Returns B03 and shipping refunds B02 | High | owner policy approval before relevant implementation/launch |
| R08 | Mixed-cart payment B01 | High | approve full online payment proposal before E05 |
| R09 | Shipping rates/PINs/product data B05 | High | owner supplies verified data before acceptance |
| R10 | COD abuse B06 | Medium | define serviceability/confirmation policy before launch |
| R11 | AI-generated defects | High | scoped tasks, separate review, CI, human checks |
| R12 | Heavy media and cold starts | Medium | optimized responsive media, measure staging |
| R13 | Email delivery and provider terms | High | custom SMTP, verify limits and commercial use |
| R14 | Cross-provider region/connection incompatibility | High | E01 spike, latency/pooling tests |
| R15 | Backup misses auth or media | High | inventory backup scope, restore drill, reconciliation |
