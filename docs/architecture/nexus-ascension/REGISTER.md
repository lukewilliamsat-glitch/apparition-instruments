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

## ASCENSION B — gateway conflict correction and signed diagnostic host (14 December)

### Gateway acceptance
- Initial run 49319763304 failed on stale evidence because intentionally raised SQLSTATE 40001 (serialization_failure) was repeatedly retried by PostgREST v12.2.3, generating excessive isolated database logs. Supabase documents this exact failure mode: https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b . No production traffic involved. Superseded run 49320960204 also began before correction; do not consume its oversized logs or treat it as acceptance. Connector has no cancel action. Gateway trigger subsequently narrowed to gateway-specific paths; bounded 8s HTTP request timeout and gateway log tail added.
- Corrective source e1436a0103e2af4f7806901866c4eca65e178804. Separate transactional runtime/nexus-ascension/conflicts.sql and conflicts-rollback.sql guard exactly five deliberate business-conflict raises in command63_financial_nexus, command63_financial_save and eclipse_finance.check_recorded_costs. They map 40001 to PT409 and preserve genuine PostgreSQL serialization failures, all calculation logic and original seals. No migration applied in production. Reviewed exact sealed static sources: no literal 40001 handling in NEXUS financial modules; unrelated module handlers retained unchanged. Full hosted save UX and targeted save-conflict HTTP regressions remain pending; corrected read gateway alone is not write acceptance.
- Corrected run [49321662442](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49321662442), job 151766345591, success. Artifact 16772801069 digest 3f73f0cb2be53cf2d71f96fa13ba5916141d478d1dc616a2f3999cacf19f83c5 independently downloaded, outer digest and evidence text verified. All three sealed candidate SQL files were checked against their exact archives. Real local PostgREST role switching with synthetic JWT: combined detail/report parity (260 rows), current fingerprint accepted, stale fingerprint HTTP 409 PT409 promptly returned, duplicate UUID bounds and direct-table/private-helper denials passed. Anonymous 401/42501; nonmember 403/42501; expired and tampered JWT 401/PGRST301. This is isolated transport acceptance, not actual Supabase-hosted Auth or live all-order comparison.

### Diagnostic host candidate
- Re-read deployed Marketplace v21 (JWT enabled); all 11 files byte-identical to runtime/watchtower-b2/recovery. Narrow overlay, no replacement of commercial actions. Source e575fb8f2c6532adad82a4b472ccf76697ef47bc plus test source b0a77a6e83d6fa7d658aa7f676e11ca228901895. Candidate lookup.sql is service-only with fixed two-order allowlist, exact current seller/subject link and admin membership checks; rollback drops only new lookup. Host uses verified real session before comparing explicit owner UUID configuration, production only, disabled unless NEXUS_BILLING_DIAGNOSTIC_ENABLED=true; NEXUS_BILLING_DIAGNOSTIC_OWNER must be explicitly configured after verifying owner identity, no generic admin-to-owner inference. Existing consent and signer used inside host, no key provisioning/rotation or commercial writes. Bounded six pages of exact orderId billing_activity GET. Output redacted aggregate only; empty/malformed/unavailable never implies confirmed zero. Initial scope AI-010055 and AI-010106 only. No new credentials set or provider request made.
- [49321859992](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49321859992), job 151767061127 passed actual patched handler with injected fixture provider/auth/RPC responses and generated ephemeral signing key. Fixture verifies positive 24p, empty/failure, conflicting identity, nonowner/disabled/unlinked rejection, fixed scope, no write RPC, duplicate and credit-only rejection, zero unconfirmed. Artifact 16774131214 digest f054483f64c5eb4f6b3052e1237810b152940715f3d28bfb0206bb124e92459f; independent archive hash, all 15 inner manifest entries and SOURCE verified. Native lookup SQL/ACL acceptance and real owner/host binding/actual signed provider shape and attribution are still required before any diagnostic release or use. Do not publish this candidate yet. No financial/stock/fulfilment data changed.

### Remaining gates and handover
Full live order comparison, compatible isolated hosted environment, actual hosted Auth and screens, focused save-conflict and lookup SQL/ACL acceptance, explicit owner-approved diagnostic installation/configuration and signed eBay acceptance. Prior stocktake and legacy writer convergence pending; preserve B1 separately releasable and Forge/Chain independently. No further Astra used, no production installation or publication, no paid resources. Workflow trigger-only followup c792c5a35b41e9aa21fba65be7a4538d22ef9dcd. ANCHOR and master workbooks outstanding.


## ASCENSION C — final isolated gates (14 December)

- Source `d911186e4e295240a3505f18774eb6c4e1f12135`; [run 49324328081](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49324328081), job 151775900476, completed success. Evidence [artifact 16773458660](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49324328081/artifacts/16773458660), GitHub-reported SHA256 `00c1ba848a25519932b34428a64ffd8bf014eb02e31a0a6bfcedff9664448cde`; actual logs inspected, archive not independently downloaded in this pass.
- New focused tests in runtime/nexus-ascension/final-setup.mjs and final-gates.mjs reuse exact sealed migrations (all three archive manifests and SQL equality verified by CI), corrected conflict patch and real loopback PostgREST. Save: audited commit, same-request replay, changed-payload rejection, normal structured revision and order-basis conflicts, three deliberate save exception branches return HTTP 409 PT409 without retry. Defensive zero-row update branch exercised using fixture-only trigger suppression; unresolved request simulated with matching pending receipt; changed fulfilment source tested directly. Failed exception requests leave saved document hash, revision, request and history counts unchanged; denied anon/nonmember/service writes; subsequent valid save increments audit once. No business SQL changed.
- Diagnostic exact lookup.sql installed on disposable native PostgreSQL with production-shaped column types verified by read-only metadata inspection. HTTP and native privilege inspection: only service_role executable, authenticated admin/nonmember/anon denied; two exact synthetic linked orders resolve, nonmember actor, wrong seller, nonallowlisted order, expired consent, sandbox, mismatched/malformed ref and ambiguous duplicate return null. Generic admin is not treated as owner by the host; explicit owner gate remains required. No real seller credentials or data transferred to CI.
- All outstanding focused isolated gates closed. Prior host fixture and combined gateway evidence retained. Production unchanged; no actual seller call, production deployment, paid environment or live comparison.

### Protected diagnostic release intent — prepared, NOT authorised

1. Before deployment: verify production Edge v21 source matches the exact 11-file recovery and JWT setting; verify exact sealed diagnostic artifact 16774131214 (source b0a77a6e83d6fa7d658aa7f676e11ca228901895, SHA256 f054483f64c5eb4f6b3052e1237810b152940715f3d28bfb0206bb124e92459f) and lookup/rollback contents. Check schema/ACL drift, scheduler/reader settings and unchanged commercial writer gates. Do not provision or rotate keys. Confirm explicitly configured owner UUID through authenticated owner-controlled configuration, not generic membership.
2. Separate protected owner approval required for lookup migration and exact diagnostic Edge overlay deployment. Install lookup with service-only grant, verify ACL, publish existing handler plus diagnostic action with JWT preserved; diagnostic remains disabled until owner configuration verified. No Pages release or other NEXUS migration in diagnostic package. Recheck existing route health and negative unauthorised requests; only then enable for explicit owner. No credentials in logs or chat.
3. Owner-authenticated real read only for AI-010106 positive control and AI-010055 missing-evidence target, fixed exact linked refs and bounded pages. Preserve current account consent and signer; existing token helper only reads refresh token and caches access token in process, no persisted commercial writes; financeKey read only. Inspect actual response semantics/coverage and compare positive control to saved evidence. Return redacted aggregate; unknown/empty/error or mismatched evidence cannot imply zero or trigger amendments. No lookup expansion, new links, data repairs or fee backfill. Seven other orders remain unresolved.
4. Disable diagnostic after bounded validation; if failure, disable first, restore exact v21 source, verify live service/ACL and drop only diagnostic lookup via rollback. Do not touch canonical financial records. Report exact artifact/run/deployment/recovery identity.
5. Actual hosted comparison is separate: existing staging incompatible; prepare a documented dependency migration plan and controlled minimised snapshot with no customer-identifiable exports to CI. Owner approval needed before changing staging or provisioning any resources. Live candidate-vs-legacy comparison and real hosted application acceptance still gate B1; stocktake, legacy writer convergence, Forge/Chain publication remain separate.

No production actions authorised by this register. Feature freeze unchanged.
