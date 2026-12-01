# CURRENT STATE — Apparition Instruments

Updated 1 December 2026. Start here for production, active work and the next operational action.

| Reference | Verified production |
| --- | --- |
| Current publication | 116 — MARKETPLACE: CONVERGENCE. Application published. Genuine eBay activation pending. |
| Cloudflare production | `95b29a49-5123-4510-977a-6ff9a8594303`, canonical at `apparitioninstruments.co.uk` |
| Application source | `engineering/marketplace116` at `1de264f0bed7c200ca788d551624b6a47e5ab6e2` |
| Protected publication and live readback | [46692547703](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46692547703), `engineering/phoenix66-preview` at `cb00068b75a72a9b65dfd8f59a15b7d032e5005a` |
| Isolated acceptance | [46691667366](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46691667366), sealed artifact `15512051486` |
| Database | `20261201163138` `marketplace116_convergence` installed. Previous `20261201123137` `eclipse115ea_weighted_landed_costs`. |
| Edge | `marketplace116` v1, JWT verification and server-side Admin check |
| Immediate static recovery | 115E-A `c95b0352-843f-48ce-8f73-99da9ad08aab`, source `70b80cc63ab6d9ff975d527fe274da7ea25b82c0`, publication [46647345620](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46647345620) |

## Active work and next action

116 application engineering and acceptance source are pinned above. No unpublished migration or replacement artifact is pending. No new engineering branch has been started for further modules.

The owner reports eBay developer approval pending. Production and sandbox lack genuine seller consent and UK finance signing. All six automation switches are off. No provider read or write, historical import, dispatch message or production test transaction was performed. The uploaded reports served only as reference evidence.

**Next action after approval.** Complete the production keyset and eBay account-deletion requirements, configure protected Supabase Edge secrets, then use Marketplace → Settings → Connect or reauthorise eBay. Verify the UK seller and bounded order/finance reads. Review exact variations and shared stock before choosing an import cutover. [Setup and acceptance locations](docs/operations/marketplace116/README.md#provider-setup-after-ebay-approval).

## Operational status

| Module | Status and limitations |
| --- | --- |
| MARKETPLACE | [Administration workspace](https://apparitioninstruments.co.uk/admin/marketplace/) tested in isolated provider, database and browser fixtures. Ten offers use nine commercial SKUs. Eight canonical visible SKUs applied to existing inventory. Historical aliases retained. The Alpha mini retains its local individual-sale restriction. Both 0.047 µF singles share a pool. A matched pair requires two measured units and remains blocked from ordinary import. Exact provider variation identities, scheduled reads and outbound writes remain pending. |
| Dispatch | Durable review queue and Send later tested. Extra email is disabled pending permitted transactional eligibility. Use eBay Messages for a permitted follow-up. |
| ECLIPSE | Four manual financial fields. Net revenue independent of total expense completeness. AI-010044 and AI-010046 have verified £0.10 packaging and £0.91 actual postage. Verified sale-time acquisition evidence is unavailable. An explicit current-cost estimate at £0.398457 per unit remains separately classified. |
| IRONCLAD | Weighted landed cost snapshots, stable component IDs, retained invoice basis and evidenced actual GBP payment reconciliation. |
| QUARTERMASTER | Packing is independent of financial revision and postage expense. Tracked and untracked fulfilment distinct. |
| UNITY, storefront, THE WORKSHOP, SPECIMEN VAULT | Baseline routes and private access guards verified. Workshop secure condition photography remains deferred. PHANTASM homepage and retired standalone redirect live. |
| Outstanding owner reviews | Prior model rights, physical switch continuity, push/pull and partial-split activation, and deferred 3D refinements remain open. |

Recovery restores the previous static application. Preserve the compatible private data, stable identifiers and subsequent genuine transactions. No new programme is authorised after this 116 publication. Provider activation and known limitations are tracked above.

The master roadmap and task workbooks were updated in place, versions `4` and `10`. Both include the 115E releases, 116 publication and the separate eBay activation dependency.

[116 release receipt](docs/operations/marketplace116/README.md) · [Master state](docs/operations/astra-succession/01-MASTER-STATE.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Resource Efficiency Directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
