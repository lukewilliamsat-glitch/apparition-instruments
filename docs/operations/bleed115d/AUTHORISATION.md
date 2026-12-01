# AUTHORISATION 115D — THE BLEED
## ADVANCED HARNESS CONFIGURATION, COMMERCIAL ACTIVATION & VISUAL REFINEMENT

### 1. Executive directive

Authorisation 115C — THE ARCHITECT: EVOLUTION is published, closed and accepted by the owner.

The owner has reviewed the delivered specimen corrections and is satisfied with the changes.

The owner now authorises a consolidated development and production publication pass covering:

- Complete 3D treble bleed assemblies.
- Dedicated resistor inventory management.
- Inventory editor error correction.
- Alpha and CTS push/pull commercial activation.
- PRS-style partial coil splitting.
- CTS long-shaft model integration.
- Switch and output jack visualisation.
- Remaining PHANTASM visual corrections.
- Shared electrical and rendering architecture.
- Outstanding continuity administration.

Complete all safely validated functionality and publish directly to production.

### 2. Authoritative baseline

Read the authoritative CURRENT-STATE discovery document:

https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/main/CURRENT-STATE.md

Accepted 115C production:

f99083c7-92e5-43df-9767-8c21a38fb833

Successful protected publication:

46499660649

Published application source:

e048efcc72f617a21105ab139d5b8d5670029277

Latest installed migration:

20261130191005 — evolution115c_cts_register

Six private model revisions have already been activated and accepted.

Do not rebuild accepted specimens, reinstall completed migrations or repeat historical acceptance checks unnecessarily.

### 3. Inventory error correction

The owner encountered the following error whilst working with the CTS A500K push/pull short-shaft inventory record:

"Admin components is unavailable (500). No browser-local data was used."

Investigate and correct the underlying cause.

Identify whether the failure occurs during component retrieval, editing, saving, activation or digital asset association.

Review relevant application and database evidence.

Check whether other potentiometer variants or inventory categories are affected.

Preserve:

- Existing inventory identifiers and SKUs.
- Stock quantities.
- Acquisition costs.
- Retail and kit pricing.
- Product specifications.
- Digital asset associations.
- Historical order references.
- Audit history.

Do not delete and recreate affected inventory records.

Retain the existing prohibition on browser-local fallback data.

Improve error reporting where practical, without exposing sensitive internal information to customers.

Validate the corrected inventory workflow.

### 4. Dedicated Resistors inventory category

Introduce a dedicated inventory category:

Resistors

Support appropriate specifications including:

- Manufacturer.
- Series.
- Resistance.
- Resistance unit.
- Tolerance.
- Power rating.
- Construction.
- Manufacturer part reference.
- Description.
- Acquisition cost.
- Retail and kit pricing.
- Stock quantity.
- Digital asset association.

Support resistance values in Ω, kΩ and MΩ.

Use a consistent canonical representation internally.

Avoid duplicate entry of equivalent electrical specifications.

The owner has already registered two partial coil split resistor products under Other.

Expected identifiers:

- RES-VISH-CMF55-1K1-1P
- RES-VISH-CMF55-2K2-1P

Expected product references:

- CMF551K1000FHEB
- CMF552K2000FHEB

Confirm the actual existing records before making changes.

Migrate these products into Resistors without changing their identifiers, stock, costs, descriptions or history.

Do not create duplicate products.

Do not automatically expose them for individual retail sale.

### 5. Inventory category administration

Where safely achievable using the existing architecture, extend Catalogue Settings to support authorised management of inventory categories.

Provide:

- Add category.
- Rename category.
- Display ordering.
- Active or archived status.
- Appropriate specification field configuration.

Preserve stable internal category identifiers.

Do not permit destructive deletion of referenced categories.

Existing electrical, inventory and commercial logic must continue to recognise established component categories.

Do not allow an arbitrary category change to bypass product compatibility validation.

If full dynamic category administration requires disproportionate restructuring, deliver the dedicated Resistors category and defer the broader editor with documented limitations.

### 6. THE BLEED — specimen development

Develop reusable 3D treble bleed components and complete assemblies.

Check the existing SPECIMEN VAULT register before assigning references.

Retain the established reserved references where appropriate:

- SV-003 — Premium treble bleed capacitor.
- SV-004 — Precision axial resistor.
- SV-005 — Standard treble bleed capacitor.
- SV-006 — Treble bleed assembly or assembly family.

Use authoritative product specifications, available manufacturer dimensional drawings, genuine product photographs and existing assembly definitions.

Develop the following component geometry:

- CDE 225P 0.001 µF premium Orange Drop capacitor.
- Vishay Dale CMF55 axial resistor.
- Standard treble bleed capacitor geometry matching the actual supplied product.

The precision resistor geometry should be reusable for supported resistance variants where physically representative.

Do not assume that every treble bleed option uses the same capacitance, resistance or electrical topology.

Preserve the correct component scale, lead diameters, insulation, materials and physical mounting relationships.

### 7. Treble bleed markings

Use appropriate verified component markings.

For capacitors, preserve the accepted dot-matrix marking conventions where applicable.

For resistors, generate appropriate resistance identification or colour bands only where the physical product uses them.

Do not invent manufacturing codes, date codes or batch markings.

Do not substitute generic manufacturer markings for verified product details.

Maintain separate model geometry and product-specific electrical metadata.

Where exact markings remain unverified, retain an appropriately identified representative model.

### 8. Complete treble bleed assemblies

Develop reusable assembly representations for the existing treble bleed configurations supported by Apparition.

Inspect the authoritative catalogue and electrical definitions for:

- Capacitor-only configurations.
- Parallel RC configurations.
- Series RC configurations.
- Existing PRS-style treble bleed options.
- Existing Duncan-style treble bleed options.
- Premium treble bleed configurations.
- Other existing named assemblies where supported.

Use the actual product configuration rather than assumptions derived from its marketing name.

Preserve each assembly's correct electrical topology.

Show physically credible:

- Capacitor and resistor positions.
- Formed component leads.
- Insulating sleeves where applicable.
- Solder joints.
- Potentiometer terminal connections.
- Component orientation.

Register independently selectable components and connection anchors for future interactive installation guidance.

### 9. Treble bleed stock and costing boundary

The owner explicitly does not wish to register the CDE 0.001 µF capacitor and 150 kΩ resistor as separate inventory products at this stage.

They are used exclusively in the complete treble bleed assemblies.

Respect this decision.

Model the individual parts digitally within SPECIMEN VAULT without requiring independent commercial inventory records.

Continue to use the complete treble bleed assembly as the authoritative stocked and costed product.

Do not introduce:

- Duplicate component stock.
- Separate component deductions.
- Double-counted material costs.
- Additional individual retail listings.
- Artificial inventory products.

This differs from the 1.1 kΩ and 2.2 kΩ partial coil split resistors, which the owner has registered separately.

### 10. THE ARCHITECT — 3D treble bleed integration

Integrate the selected treble bleed configuration into the existing customer-facing 3D harness.

When a customer selects a supported treble bleed option:

- Display the corresponding assembly.
- Position it on the appropriate volume potentiometer.
- Show its validated connections.
- Update the relevant 2D wiring diagram.
- Preserve the existing kit price and inventory logic.

Support independent neck and bridge configurations wherever the existing commercial system permits them.

Removing a treble bleed selection must remove its associated geometry and electrical connections.

Preserve correct behaviour across Modern, 50s and 60s wiring.

Avoid floating leads, excessive wire lengths, intersections and physically implausible soldering positions.

Use the accepted 115C grounding jumper refinements as the visual standard.

### 11. Push/pull inventory readiness

The owner has reviewed existing potentiometer records and activated most eligible products.

Read the current authoritative inventory state.

Do not rely on the inactive inventory snapshot recorded during 115C.

Check available Alpha and CTS push/pull variants, including:

- Short shaft.
- Long shaft.
- Resistance.
- Taper.
- Actual product identity.
- Acquisition cost.
- Stock.
- Active status.
- Availability for wiring kits.

Use existing records.

Do not automatically activate products that the owner has intentionally left inactive.

Do not manufacture stock or assume that an active product is in stock.

Where individual variants remain unavailable, retain those specific options as unavailable rather than blocking all eligible configurations.

### 12. Push/pull kit activation

Activate validated Alpha and CTS push/pull options within the customer wiring kit builder.

Initially support independent upgrades to:

- Neck tone.
- Bridge tone.

Allow either or both eligible controls to be upgraded.

Preserve the existing standard volume controls.

Use the centrally registered provisional upgrade prices:

- Alpha push/pull replacement: +£4.50 per potentiometer.
- CTS push/pull replacement: +£6.50 per potentiometer.

These are incremental replacement prices.

Do not charge for both the original standard potentiometer and its replacement.

Check actual recorded costs and commercial viability.

Do not silently change the owner's provisional prices.

Keep pricing editable through the existing administration interface.

Activate only combinations with verified product compatibility and valid fulfilment support.

### 13. PRS-style partial coil splitting

Activate the existing disabled-draft partial coil split configuration where the required inventory and electrical evidence are available.

Initial configuration:

- Neck pickup: 1.1 kΩ resistor.
- Bridge pickup: 2.2 kΩ resistor.
- Pot pushed down: normal full humbucker.
- Pot pulled up: partial coil split.

Provisional price:

+£3.50 per pickup.

Only display the option when a compatible push/pull control is selected.

Allow independent neck and bridge selection.

Removing the relevant push/pull selection must remove its dependent partial split selection, resistor requirement and incremental charge.

Use the actual resistor products registered by the owner.

Require compatible passive humbuckers with accessible coil-series connections.

Do not imply universal pickup compatibility or official PRS endorsement.

Validate the resistor arrangement and actual switch continuity against appropriate manufacturer documentation and product-specific evidence.

Distinguish the physical Alpha switch terminals from the CTS side-PCB terminals.

Do not apply CTS 18VRG terminal positions or specifications to the actual PCB-style commercial products.

If physical continuity verification remains necessary, retain only the affected configuration as disabled and provide the exact outstanding test required from the owner.

Do not activate an unverified electrical configuration.

### 14. Partial coil split visualisation

Integrate validated partial coil split configurations into the authoritative 2D diagrams.

Where approved compatible geometry is available, display the resistor and associated connections in the 3D harness.

Maintain physically realistic resistor placement, lead routing, insulation and grounding.

Use product-specific conductor colour mappings only where verified.

Otherwise use neutral electrical function labels.

Do not depict incorrect soldering locations.

Where the representative CTS 18VRG geometry does not match the actual PCB-style switch, preserve the verified 2D diagram as the installation authority.

Do not undertake advanced push/pull animation or real-time electrical simulation during this pass.

### 15. CTS long-shaft integration

Complete automatic model selection for eligible standard CTS potentiometers.

Use:

- SV-001 — CTS standard short shaft.
- SV-019 — CTS standard long shaft.
- SV-018A — representative CTS push/pull short shaft.
- SV-018B — representative CTS push/pull long shaft.

Reuse the existing converted assets.

Do not reconvert the accepted models unnecessarily.

Ensure resistance and taper remain driven by the actual inventory product.

The long-shaft 450G geometry must not introduce incorrect 250K specifications into 500K product configurations.

Maintain the distinction between actual PCB-style CTS products and representative 18VRG visual assets.

Use approved public revisions only.

If source reuse permissions remain unresolved, retain private custody and an appropriate customer-facing fallback.

Do not bypass private asset restrictions.

Alpha long-shaft geometry remains outstanding until appropriate source geometry or dimensional evidence is available.

Do not stretch or misrepresent existing Alpha models.

### 16. Toggle switch and output jack integration

The owner has reviewed the existing inventory.

The following stock and kit prices were observed during owner review on 1 December 2026:

- Epiphone three-way toggle: 3 units; +£9.99.
- Switchcraft three-way toggle: 0 units; +£29.99.
- Epiphone mono output jack: 1 unit; +£5.00.
- Pure Tone multi-contact mono output jack: 0 units; +£8.00.
- Switchcraft mono output jack: 0 units; +£8.00.

These are review observations, not instructions to overwrite live stock.

Read current authoritative inventory and preserve legitimate subsequent changes.

Retain existing kit add-on prices.

Add appropriate toggle shaft-length and mounting specifications where supported.

Do not infer short or long variants without evidence.

Integrate the selected switch and output jack into the 3D customer harness where public asset permissions and actual electrical terminal mappings have been validated.

Reuse SV-012 and SV-013 where compatible.

Maintain correct differentiation between:

- Mono TS jacks.
- Stereo TRS jacks.
- Multi-contact jack designs.
- Different selector switch configurations.

Do not depict representative geometry as an exact Pure Tone, Switchcraft or Epiphone product without evidence.

Keep unavailable products unorderable.

Preserve the existing validated 2D configuration when public geometry or terminal verification remains outstanding.

### 17. Commercial and fulfilment integrity

All newly activated options must flow through the existing authoritative systems for:

- Kit configuration.
- Pricing.
- Component resolution.
- Bill of materials.
- Stock availability.
- Reservations.
- Basket.
- Checkout.
- Order snapshots.
- Picking.
- Assembly instructions.
- Costing.
- Financial records.

Ensure that:

- Replacement potentiometers replace the correct standard component.
- Partial split resistors are included in the correct quantities.
- Complete treble bleed assemblies are not double-counted.
- Selected switches and output jacks retain their existing pricing.
- Unavailable or incompatible combinations cannot be purchased.
- Prices and dependent options are validated server-side.

Preserve existing order history.

Use isolated fixtures or staging for transactional validation.

Do not create artificial production orders, payments or stock movements.

### 18. PHANTASM — CTS casing markings

The owner has identified reversed or mirrored CTS casing markings, exposed by the improved lighting.

Correct the affected CTS text orientation.

Inspect whether the defect originates from:

- Mirrored geometry.
- Texture orientation.
- UV coordinates.
- Assembly transformations.
- Incorrect surface orientation.

Correct the underlying cause.

Preserve genuine manufacturer markings and physical embossed geometry.

Ensure the text is readable from the correct exterior viewing position.

Review affected appearances in:

- SPECIMEN VAULT.
- THE ARCHITECT.
- Homepage PHANTASM.
- Approved thumbnails.

Do not invent new batch codes or replace genuine markings with unrelated text.

### 19. PHANTASM — Chapter II transparency correction

The owner has identified visual defects when selecting CTS 450G Pot and 715P Capacitor inspection modes.

Non-selected potentiometers become unnaturally transparent and expose internal geometry.

Correct the de-emphasis behaviour.

Non-selected components should become subtly darker or less prominent while retaining appropriate opaque surfaces.

Avoid unintended X-Ray effects, overlapping transparent materials and exposed internal geometry.

Ensure material state restoration when switching between:

- Full Harness.
- CTS 450G Pot.
- 715P Capacitor.

Verify repeated and rapid inspection-mode changes.

Preserve accepted materials, narrative, typography and homepage chapter behaviour.

### 20. PHANTASM — inspection camera framing

Correct the reported camera framing problems.

Components currently overlap or intrude into the headline area during some inspection selections.

Maintain:

- Clear separation between typography and the 3D composition.
- Appropriate component framing.
- Smooth camera transitions.
- Correct focus targets.
- Responsive desktop and mobile positioning.
- Reliable return to the full harness view.

Use the owner-supplied screenshots as targeted regression references.

Do not undertake another broad homepage redesign.

Do not reintroduce the retired standalone PHANTASM experience.

### 21. Rendering performance

Preserve the accepted 115B and 115C caching improvements.

Extend them to the newly supported component combinations.

Reuse geometry, textures and materials.

Avoid unnecessary model downloads, repeated decoding and full scene reconstruction.

Preserve camera position during configuration changes.

Ensure rapid selections cannot display an outdated configuration.

Load only required components.

Maintain bounded memory usage and suspend inactive rendering.

Do not sacrifice accepted asset quality for unnecessary optimisation.

### 22. Shared 3D and electrical architecture

Maintain the permanent development principle:

Model once. Configure anywhere. Guide every installation.

All new component and assembly definitions must be reusable by:

- THE ARCHITECT.
- SIGNAL FORGE.
- THE GRIMOIRE.
- THE WORKBENCH.
- THE WORKSHOP.
- SPECIMEN VAULT.

Preserve stable identifiers for components, terminals, electrical connections, mounting positions, camera targets and assembly groups.

Prepare the treble bleed and partial split definitions for future synchronised written and animated installation instructions.

Do not develop the entire SIGNAL FORGE 3D generator or THE GRIMOIRE guide engine during this pass.

### 23. Preservation requirements

Preserve:

- Accepted 115C specimen geometry and revisions.
- Corrected Les Paul assembly.
- Corrected toggle switch tip.
- Bourns and Alpha material treatment.
- Studio and Detail inspection lighting.
- Existing inventory model assignments.
- Private CAD and asset restrictions.
- Existing 2D electrical definitions.
- Accepted capacitor markings.
- Existing standard kit configurations.
- THE WORKSHOP.
- UNITY.
- IRONCLAD.
- QUARTERMASTER.
- ECLIPSE.
- OMNISCIENCE.
- Customer privacy, stock, payment and financial safeguards.

Do not repeat accepted model refinement work without a specific defect.

### 24. Continuity and outstanding workbooks

Update CURRENT-STATE.md to remove obsolete statements inherited from 115B.

Ensure its entire current-state section consistently reflects the actual production release.

Retain historical release information separately and clearly identify it as historical.

Record owner acceptance of 115C.

Synchronise the two outstanding Excel master workbooks if isolated execution is available:

- Apparition_Master_Roadmap_v02.xlsx
- 03-Master-Task-Register.xlsx

Refresh their latest versions before editing.

Include 115A, 115B, Addendum A, 115C and 115D progress without overwriting legitimate subsequent updates.

If isolated execution remains unavailable, retain the documented deferral.

Workbook synchronisation must not block safe production publication.

### 25. Resource efficiency and authority

Apply the permanent Resource Efficiency Directive.

Reuse existing models, electrical definitions, application architecture, inventory records and commercial services.

Use connected plugins and isolated execution environments.

Never access the owner's personal browser or authenticated sessions.

Avoid unnecessary historical audits, repeated acceptance checks and discretionary approval stages.

This owner-authored chat authorisation explicitly permits the necessary scoped implementation, additive migrations, validated private model revision activation, legitimate inventory category migration and protected production publication.

Preserve mandatory security and transaction safeguards.

Do not bypass enforced approval requirements.

Where an individual configuration cannot be validated safely, isolate that limitation and deliver the remaining completed functionality.

### 26. Protected production publication

Complete implementation, proportionate acceptance testing and protected production publication.

The owner will manually review the delivered functionality through normal use.

Do not stop at a proposal or preview.

Do not introduce artificial production business transactions.

### 27. Completion receipt

Return a concise completion receipt covering:

- Inventory HTTP 500 investigation and correction.
- Resistors category and migrated product records.
- Category administration capabilities.
- New treble bleed specimens and final GLB sizes.
- Complete treble bleed assembly support.
- Customer-facing 3D treble bleed integration.
- Activated Alpha and CTS push/pull configurations.
- Activated partial coil split configurations.
- Confirmed upgrade prices.
- CTS long-shaft model selection.
- Switch and output jack visualisation.
- Remaining inventory or electrical blockers.
- Corrected CTS casing markings.
- PHANTASM transparency and camera corrections.
- Rendering performance.
- Stock and financial safeguards.
- Database migrations.
- Production deployment reference.
- Protected publication reference.
- Immediate recovery reference.
- Excel synchronisation status.

Clearly distinguish functionality delivered, functionality commercially activated and functionality remaining private or disabled.

Update CURRENT-STATE.md, the release register, roadmap and task register.

Begin implementation immediately.