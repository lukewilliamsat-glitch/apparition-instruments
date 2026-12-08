# CURRENT STATE — start here

[Authoritative rolling state](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-consolidated/CURRENT-STATE.md) · [116B rectification receipt and owner acceptance](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-consolidated/docs/operations/marketplace116b/ACTIVATION.md)

116B MARKETPLACE Rectification is live. Pages `d7e54c78-d97f-447f-bf10-5d8014bd0856`, source `3c020b8ac5b71e0e074367560e6a7b047ee8b6d6`, [protected publication 48083563224](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48083563224). Marketplace Admin v20 passed [protected backend gate 48083239814](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48083239814). Scheduler and deletion callback remain v15. Migration `20261208143610 marketplace116b_rectification_progress` is installed. Immediate recovery is Pages `5759d2ce-9497-42ae-95c8-cefa8dbef93e` with Admin v19.

The owner accepted v20 manual order import, single-order synchronisation and the saved 60-minute reader settings. Both readers remain enabled. All four automatic commercial writers remain disabled.

The separate **116B QUARTERMASTER Integration Rectification** is pending protected publication. Isolated SQL and desktop/mobile Chromium checks passed against the sealed v20 package. Hosted acceptance is [48091035812](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48091035812), source `daa708b4a8016172d05813c4df6d1fa56627d41d`, on [`engineering/quartermaster116b-rectification`](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/quartermaster116b-rectification/CURRENT-STATE.md). Next verify the hosted acceptance artifact, gate the additive migration and publish. Production still uses the verified deployment above.

