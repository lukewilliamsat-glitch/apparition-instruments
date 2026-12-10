# CORONATION 122A — storefront release

| Evidence | Reference |
| --- | --- |
| Initial storefront publication | [48521445794](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48521445794), deployment `97c8d121-5e87-44aa-91e3-7d6c498fa132`. |
| Catalogue-link correction | [48522172511](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48522172511), canonical deployment `abf3fdc0-45b0-4a34-9e70-61f4b855deb3`. |
| Application source | `d4b9dd2066ce5be39a6237c8ea8ad7fd72022da0`. |
| Immediate recovery | `97c8d121-5e87-44aa-91e3-7d6c498fa132`. Owner-accepted 122 recovery `8c58cb3d-0746-43d0-a652-2c9b5b0ed389`. |
| Browser and PostgreSQL acceptance | [48521056718](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48521056718) and [48521881139](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48521881139). |

The builder compares two resolved Les Paul configurations, shows prices and stock states, and links to independently offered parts in the current configuration. A second acceptance exercised a selected part without a dedicated page through the shared catalogue and a configured kit with an ordinary component through one checkout request with its original BOM. This browser test used an isolated Stripe handoff.

In native PostgreSQL the isolated rule authority validated scheduled and tiered prices, code eligibility and limits, bundle pricing and add-on eligibility. One concurrent attempt claimed the last redemption. One concurrent attempt acquired stock shared by a bundle and an ordinary item. A real unpaid Stripe test-mode Checkout Session in HOMECOMING returned merchandise £9.70, delivery £3.99 and total £13.69 in GBP. The Sandbox validation confirms Stripe amount handling. The application-to-provider settlement and ECLIPSE recording still require integration and acceptance.

The staging Supabase project was restored and the UNITY preparation and receiver functions checked read-only. No new production migration was installed. Both Marketplace readers remain at 60 minutes and four writers disabled. The master roadmap is revision 24 and task register revision 30.
