-- Use the actual financial projection, counted receipt split, pooled inventory,
-- refund and packaging records. The named fixture deliberately ends with a
-- discrepancy. Repair it inside this transaction to exercise both read paths.
BEGIN;
DO $$
DECLARE probe jsonb; item text := 'eternity-fixture'; sale uuid;
BEGIN
 SELECT id INTO STRICT sale FROM public.orders WHERE external_reference='example2';
 probe:=public.command63_financial_nexus(ARRAY[sale])#>'{records,0}';
 ASSERT probe#>>'{calculation,feesMinor}'='177' AND probe#>>'{advertisingEvidence,observedPair}'='true';
 ASSERT probe#>>'{calculation,contributionMinor}'='360' AND probe->>'kind'='estimated';
 ASSERT (SELECT refunded_pence=131 FROM public.orders WHERE external_reference='example');
 ASSERT (SELECT COUNT(*)=2 FROM marketplace116a.issues WHERE closed_at IS NOT NULL);
 ASSERT (SELECT SUM(remaining)=1 FROM quartermaster79.purchase WHERE sku='ENV');
 ASSERT (SELECT quantity=1 FROM quartermaster79.material WHERE sku='ENV');
 ASSERT (SELECT sum(remaining)=200 AND sum(cost_minor)=249 FROM ironclad69.batches WHERE component_id='transcendence-fixture');
 ASSERT (SELECT COUNT(*)=2 FROM ironclad69.receipts r JOIN ironclad69.purchase_orders p ON p.id=r.po_id WHERE p.reference='INV-01');
 probe:=public.ironclad69_read('inventory',jsonb_build_object('componentId',item))#>'{0}';
 ASSERT probe->>'reconciliation'='true' AND probe->>'known_value_minor' IS NULL;
 UPDATE public.inventory SET quantity=10 WHERE component_id=item;
 probe:=public.ironclad69_read('inventory',jsonb_build_object('componentId',item))#>'{0}';
 ASSERT probe->>'available'='7' AND probe->>'reserved'='2' AND probe->>'suggested'='5';
 ASSERT probe#>>'{pool,coverage}'='partial' AND probe->>'known_units'='6' AND probe->>'known_value_minor'='321';
END $$;
ROLLBACK;
