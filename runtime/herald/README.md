# HERALD I–IV

COMMAND → Website → HERALD. The existing stock and packing workspace remains at its original DOMINION route.

## Protected release and activation

The protected approval covers the Pages package, the exact additive storage.sql in this revision and an initial private import of the site's aggregate Cloudflare traffic. GitHub publishes Pages only. It rehearses SQL against a disposable database with a synthetic membership function. No production database credentials belong in Actions.

After the approved publish and privacy jobs pass, verify the live deployment SHA. Check the membership dependency public.command63_finance_actor() still requires an authenticated admin. Apply the reviewed storage.sql once via Supabase migrations. Check table grants, RLS and function grants. Do not apply fixture.sql or check.sql on production. The new schema stores three shared admin documents. It grants no direct API table access. Writes require the revision from the last read. A conflict requires a fresh read.

Import the private traffic snapshot via the admin CSV form, or initialise the traffic key once through an authorised private database connection after validating the snapshot with model.snapshot. Use INSERT with revision 1 and ON CONFLICT DO NOTHING for initialisation. Compare the stored coverage and totals. No production data goes in the repository or build archive. Validate the data source state from COMMAND after activation. Before activation, unavailable sources are explicit and saving is disabled.

To roll back a Pages incident, confirm the release is still current and restore the immediately preceding successful deployment from the workflow. If necessary revoke execute on public.herald_workspace(text,integer,jsonb) from authenticated. Preserve the private records. Do not reset existing commercial or stock systems.

## Evidence and reporting

* Overview rebuilds on opening, refresh and period changes using command63_financial_nexus and the OMNISCIENCE commercial summary. Choose 7, 30 or 90 complete days and an end date. Use the written brief or JSON export for review. No unattended sends, tracking scripts, scheduled spend or background account authorisation. A period above 500 sales may be unavailable. Shorten it. GBP only. Net sales deduct refunds. Contributions cover complete evidence only. Linked debits and paired fees overlap. The promoted subset cannot establish incrementality.
* Traffic is a dated aggregate snapshot, separate from measured Search Console queries. The ratio uses paid website orders and reported visits across a covered period. Cloudflare uses UTC and may sample or miss traffic. UK trading dates can differ. No session-level attribution. Missing coverage never implies zero. The private Cloudflare collector uses one-day groups and five aliases per request. With a read-only analytics token in CF_ANALYTICS_TOKEN and CF_ACCOUNT_ID on a trusted operator machine, run node runtime/herald/traffic.mjs YYYY-MM-DD 60 for a completed UTC end date. Keep the output private. An existing authorised Cloudflare integration can supply the same query via collect. Never place a token in browser assets.
* CSV ingestion replaces one report after preview and confirmation. Use a complete period, one row per group, YYYY-MM-DD dates, integer counts, and no personal data. Traffic columns are date,source,path,views,visits. Search columns are date,query,clicks,impressions. Use daily query rows from the Search Analytics API, aggregated across all other dimensions. A single totals export without dates is unsuitable. Use the saved end date to review an older snapshot.
* Research contains dated retail alternatives with source links. The two references are different specifications or formats. Only an explicitly equivalent comparison shows a unit price gap. Review supplier terms before acting. Editorial ideas are prompts, never measured demand.
* Campaigns are plans only. A planned date has no publishing side effects. Briefs and campaign codes are shared with authorised admins. Copying a tagged URL is an explicit action. Archive completed plans. No spend, price changes, customer data or outbound calls to social networks.

## Build

Use the exact verified ASCENSION parent and source in herald.yml. Extract static.zip to static and use FILES.sha256 as baseline.sha. Run node runtime/herald/build.mjs, node runtime/herald/test.mjs, python3 runtime/herald/audit.py and node runtime/herald/journey.cjs with Playwright and CHROME configured. The browser fixture intercepts all requests. The development-only --record option regenerates the manifest.
