# NEXUS · GRAND CONVERGENCE

This is an admin-only Pages release over IRONCLAD V. It needs no database activation, stock conversion, channel writes or changes to scheduling. The production approval and rollback checks remain in the existing workflow. Revert Pages to the pinned prior deployment if a signed-in workspace regresses.

## How to review

1. Open COMMAND Overview. The operational queue checks current records independently of the selected sales dates. Checks refresh every five minutes while visible. Use Refresh sales for the selected period. The four workshop cards open the corresponding queue or packaging filter. Only the oldest three open orders are shown inline.
2. Follow a purchase review, check the order and inspect its history before recording a separate decision. Saved costs include historical exceptions. A current estimate never writes a missing cost back to the order.
3. Compare Stock health with the queue. COMMAND uses active stock only. IRONCLAD shows archived records as well. Untracked physical counts are separate from gaps on tracked units. Both use the same classifier. Neither is a reason to deduct stock.
4. Expand Manufacturing. Capacity is per recipe, before waste. Shared inputs cannot be added across recipes. Compare loose counts first. An earlier build can already have used some of the parts. The last normal build shown for a recipe checks up to 25 recent movements for its exact timestamp and quantities. An adjacent upstream change within 15 minutes prompts a count check, without claiming it was an error or attributing it to an order. The existing build preview remains authoritative.
5. Follow Review this period into Business financials. Current sales exclude archived records and classified tests, with an overlap counted once. Gross payments, refunds and contribution remain separate by currency. The saved ledger retains its original population and export. HERALD uses completed UK days and GBP. Its financial links carry the selected period.
6. Expand unresolved or estimated orders and use Check costs. The detail must match the same order and evidence version. Follow the order reference for any action. An absent fee, component cost or postage amount stays unknown. A provisional contribution is separate from complete contribution.

## Boundaries and checks

The operational reads use several existing authorised snapshots. They are not a single database transaction. Changed queue totals, disagreement on recipe availability, mismatched financial revisions and incomplete lookups require a refresh. Job status describes automation health. Marketplace reviews and saved order costs can still be open when all jobs are current. Current evidence supports up to 500 orders per period within existing response limits. For larger periods use the saved ledger or choose shorter dates.

The protected job rebuilds and verifies the prior manifest, applies build.py and checks the changed files and the complete resulting manifest. The tests use synthetic inputs and intercept browser network requests. They cover auth, finance and stock boundaries, navigation, stale reads, a partial outage, mobile layouts and the existing purchase, assembly and reporting journeys. After approval the publisher verifies the served routes and modules against the artifact.
