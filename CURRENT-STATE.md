# CURRENT STATE — start here

[Authoritative rolling state](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-consolidated/CURRENT-STATE.md) · [116B receipt and owner setup](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-consolidated/docs/operations/marketplace116b/ACTIVATION.md)


Pages `c16849a2-efb0-40d2-9d0e-947f7e40167f`, source `7d54e39167f7579d217b69afaa07d76bd35d47a0`, [protected release 47914638412](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47914638412), immediate Pages recovery `e17c128d-93d2-4d59-bd17-2adf33a6d91e`. Marketplace Admin v16 from `3141eaae08c9ef40d95b2c1896271f5198413558`, [protected backend 47913981265](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47913981265). Scheduler v14 from `799b281cd0aceecf11e324c45bcce9857128f8e1`, [protected reconciliation 47914836174](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47914836174), prior operational scheduler v13 recoverable from the Admin source commit. Previous authenticated Admin v15 source `2f4f664ceabce19121ea576d84f244c7fceac195`. Retain migration `20261207204038 marketplace116b_operational_reads`, Vault material and signed evidence when rolling back. Pause both readers before any rollback to the dormant pre-operational backend.

Order retrieval and Financial retrieval are enabled at the existing five-minute cadence. Both completed real scheduled runs on 7 December at 20:44:03 and 20:43:03 UTC respectively. Existing protected scheduler lease recovery acceptance [46702274767](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46702274767) applies to the same lease, retry and backoff SQL. No forced production failure was introduced. Order import, financial reconciliation, listing stock and dispatch remain disabled.

Review unavailable order AI-010037 and older Finance evidence by bounded date range. Keep unresolved privacy cases in evidence-based triage. Commercial writers remain a separate verified-control and approval decision.

The master roadmap and task register are synchronised at revisions 12 and 18.
