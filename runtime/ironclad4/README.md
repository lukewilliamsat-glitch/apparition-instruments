# IRONCLAD IV

This Pages release uses the existing purchase, quick receipt and reviewed correction functions. No schema change or historical recalculation is required. Roll back Pages to the preceding IRONCLAD III release if necessary.

For a single VAT rate, enter each net line and the VAT shown for those lines. VAT, customs duty, discounts and fees use line value. For mixed rates or line-specific taxes, use the inclusive totals from the invoice instead. Delivery can follow quantity or value. The writer allocates currency conversion differences by value including freight. That case is labelled separately.

The preview uses integer pence and cumulative shares. If a combined split differs from the preview, the editor submits each exact line allocation through the existing manual method. The writer validates the overall sum. On reopening, the editor compares the allocations to infer the delivery choice. If both give identical pennies, quantity is the default. Check the preview before correcting a legacy bespoke allocation.

Expected payment follows the invoice. Only entered payments and existing payment evidence are sent to the payment workflow. A difference requires acknowledgement and a reason. Changing a received item or removing a line still goes through the reviewed correction function.

Verify the picker, inclusive and separate VAT, delivery and payment controls without saving a live test. The browser tests run with isolated fixtures only.
