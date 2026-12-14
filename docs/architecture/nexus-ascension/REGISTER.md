# ASCENSION A — acceptance and reconciliation register
14 December 2026. No production changes. Retain all four Operational Core seals and B1 corrected seal. Independent review at engineering/nexus-operational-core-review:docs/architecture/nexus-operational-core/WIZARD-REVIEW.md.

## Gateway acceptance
Workflow 49319763304, source ec3229435d276f929486283d973752082e913523, isolated branch engineering/nexus-ascension. The pinned sealed B1 Addendum A, Forge and Chain SQL artifacts are checked against archive digests and internal manifests, then installed into disposable PostgreSQL 17 fixture. PostgREST v12.2.3, loopback only, synthetic JWTs and fixture identities. Test detail/report evidence parity, revision rejection, negative permission cases, invalid tokens and direct table denial. The sealed SQL verification step passed; actual gateway test outcome pending at register creation. No full hosted Supabase Auth or actual order comparison implied. No permanent infrastructure or production credentials used. Existing staging remains incompatible; two Supabase projects listed, no new project created.

## Signed eBay diagnostic gate
Existing v21 source re-inspected. The existing finance action stages financial evidence, financeCompare writes issue state, compare writes issue state. None may be invoked as a pure diagnostic. Private B1B diagnostic factory exists in runtime/nexus-core/assurance/billing.mjs. Live host binding still absent. Read-only catalog inspection of marketplace116_server, marketplace116a_admin, marketplace116b_operational and marketplace116b_privacy_operator confirmed admin membership guard, connection read, token read and key-read paths; no secrets queried. public.admin_members contains only user_id and created_at, no owner role. Do not substitute generic admin membership for the approved owner-only binding. Proposed binding: verify real user session and explicit owner entitlement/configuration, production seller identity, exact local order UUID and matching seller-scoped link before invoking existing signer with fixed GET billing_activity, exact orderId filter and bounded pagination. Existing token refresh may obtain a provider access token without committing a commercial write; do not rotate keys, reserve operational jobs or stage evidence. No new secret handling outside host. If owner authority or seller link absent, reject before any signed read; do not bypass. A separate protected diagnostic release is necessary. No provider call made.

Live identity inventory for eight missing advertising categories:
| Order | Exact reference syntax | Matching active production seller link |
| --- | --- | --- |
| AI-010016 | yes | no |
| AI-010017 | yes | no |
| AI-010018 | yes | no |
| AI-010020 | yes | no |
| AI-010024 | yes | no |
| AI-010025 | yes | no |
| AI-010037 | no | no |
| AI-010055 | yes | yes |
Positive control AI-010106 (linked, confirmed nonzero saved advertising). Initial two-order diagnostic target only: AI-010106 and AI-010055. Other six syntactically plausible references need independently verified provider/order identities; malformed AI-010037 remains unresolved, never classify or delete as a test merely on that basis. No automatic link creation or fee backfill. Keep 28 unattributed charge records independent.

## Stocktake preparation
Source: prior independently verified read-only inventory count. Quantity register only; not stocktake evidence. Each row requires actual counted quantity, date, owner confirmation, lot/receipt or opening-stock evidence where available, and recorded reason for any correction. Unknown acquisition stays unknown. Do not invent purchases or opening batches until evidence and an audited adjustment are approved.

| Component ID | Current recorded quantity | Represented batch units | Physical counted | Evidence |
| --- | ---: | ---: | --- | --- |
| bleed-cap | 200 | 0 | pending | pending |
| bleed-prs | 42 | 0 | pending | pending |
| nissei-033 | 100 | 0 | pending | pending |
| pot-short-alpha-a | 10 | 0 | pending | pending |
| sbe-200 | 10 | 0 | pending | pending |
| sbe-600 | 8 | 0 | pending | pending |
| pot-short-cts-a | 4 | 0 | pending | pending |
| switch-epiphone | 3 | 0 | pending | pending |
| jack-epiphone | 1 | 0 | pending | pending |
| pot-long-alpha-b-push | 1 | 0 | pending | pending |
| pot-long-cts-b-push | 1 | 0 | pending | pending |
| RES-VISH-CMF55-1K1-1P | 1 | 0 | pending | pending |
| RES-VISH-CMF55-2K2-1P | 1 | 0 | pending | pending |
| Total | 382 | 0 | pending | pending |

## Release sequencing
B1 remains independently releasable. Do not bundle Forge or Chain as prerequisites for the first publication. Complete actual all-order comparison in a compatible approved isolated environment (no identifiable production exports to CI), actual hosted acceptance, applicable provider gate and protected release intent before any owner-approved production installation. B2/B3 then separately, after relevant physical and integration checks. No commercial writer activation or changes to production. ANCHOR and master workbook reconciliation remain open.
