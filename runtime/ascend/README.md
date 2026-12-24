# ASCENSION | Signal Forge III

This release layers a reviewed static overlay on the Signal Forge II package from run 59. It leaves the protected publication workflow and both owner approval gates in place. No database deployment, credential change, payment operation, campaign activation or stock adjustment is part of this update.

## Review the journeys

1. From the home page, rotate the harness at desktop and mobile widths. The transparent rendering surface now sits above the grid and dial. The real harness animation and fallback artwork are unchanged.
2. In Signal Forge, select Both. Set a vintage neck and a high output bridge. Move the cursor on either panel to compare their individual loaded responses at one frequency. The dashed mix is a separate calculation. Turn down one control and compare with a pinned design. Signal Lab now places volume and tone under the plot.
3. Switch instruments, including Strat HH and Tele SS, SH, HS and HH. The first letter describes the bridge. Reference selection belongs to Custom. In Build / Parts, link out to a component or a service and check the original tab is preserved. Only opt in to copy a public circuit to Services if desired. Review or edit its description before sending.
4. In Guided Build, choose scratch, an Apparition harness or a check of existing wiring. For a four-control Les Paul harness with an unfitted switch and pickups, verify ten stages in order. Preparation, harness mounting, bridge ground, switch mounting, switch to volumes, output jack, pickup fitting, pickup leads, continuity and final checks. A prewired harness assumes the internal control section is complete. Fitted hardware changes the installation tasks. Skipped checks stay outstanding. Use the checklist, print view and the step-specific component viewer.
5. In a confirmed customer account open My guitars, add a guitar, edit the physical details, open the circuit in Signal Forge and save a planned copy. Compare the installed and planned wiring, reopen a revision, and verify orders remain accessible. Existing owner permissions, revision conflicts and idempotency apply. A closed or signed-out session must never expose another owner's saved details.
6. In Luthier Hub, try a fault, explore a pickup, follow a reading path, use the tone bench and compare A/B. Try 22 nF in the single guide library. Legacy reading links, topic filters, articles, worksheets and comparison links remain available. In Services, select an electronics service and inspect the editable request. Prices come only from the published catalogue and are rechecked on submission.

## Limits

- Modelled response uses generic pickup parameters. Resistance alone does not determine output. The combined reference assumes in-phase sources. Unsupported combinations, including unvalidated split-coil models, must not show a guessed trace. Measured pickup data in an instrument record remains separate.
- The step viewer illustrates the part being handled. Real web models are used where available, with simplified reference shapes for some hardware. The labelled 2D diagram and the maker's pinout determine where to connect a wire. A device without WebGL can still complete the checklist.
- Guide bookmarks and installation checkmarks are saved in this browser when storage is available. Guitar records use the existing signed-in cloud project and revision service. Public circuit links omit identity fields and personal notes. Legacy Grimoire URLs are compatibility routes to Luthier Hub.
- Test images show synthetic guitars, orders, prices and contact submissions. Browser tests run on a fixture origin with outbound requests intercepted. They do not create production account records, place orders or contact customers.

## Verification and recovery

Run the pinned workflow from the engineering branch. The parent zip, previous manifest, source commit, change list, final manifest and sealed release are verified separately. The account, guide, signal and workshop test scripts also accept `--unit` from the release root with a built static tree. The Forge II regression suite stays in place.

Only approve the protected run after the matching candidate passes. The first review checks the owner and target. The second authorises publication of the sealed package. A production head change invalidates the recovery check. Static rollback target for this candidate is the verified deployment `2468a206-094a-4f2b-8d1d-a982ee7e20e7` at source `ba66425d6c3dc2b9af9059d5fdb2b43e65a84a08`. A rollback of the website does not roll back saved customer records.
