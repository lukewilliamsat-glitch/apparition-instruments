"""Instrument the pinned validator's arithmetic once. Never execute generated SQL here."""
from pathlib import Path
def read(p): return Path(p).read_text().strip()
s=read('fixture/validate.sql')
def edit(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
edit('CREATE OR REPLACE FUNCTION public.command63_finance_validate','CREATE FUNCTION eclipse_finance.nexus_b1_calc')
edit('RETURNS void','RETURNS jsonb')
edit('stock_basis text;',"""stock_basis text;
 missing text[]:='{}'; estimates text[]:='{}'; conflicts text[]:='{}';
 categories jsonb:='{}'; charges jsonb:='[]'; components jsonb:='{}';
 gross numeric; revenue numeric; direct numeric; profit numeric; delta numeric; settlement_expected numeric;
 fee_known boolean:=true; revenue_known boolean:=true; credit_known boolean:=true;""")
edit('known_cogs:=false;',"""known_cogs:=false;missing:=array_append(missing,'Acquisition '||i);""")
edit('i:=i+1;',"""if row->>'costState'='estimated' then estimates:=array_append(estimates,'Acquisition '||i);end if;
  i:=i+1;""")
edit("if jsonb_typeof(p_document->'fees')", """gross:=case p_document->>'paymentBreakdownBasis' when 'customer_gross' then products+postage when 'seller_net' then products+postage+pass end;
 if actual is null or gross is null then estimates:=array_append(estimates,'Payment basis');end if;
 if actual<>gross then conflicts:=array_append(conflicts,'Payment breakdown differs');end if;
 if pass is null and actual=gross and p_document->>'paymentBreakdownBasis'='customer_gross' then
  estimates:=array_append(estimates,'Assumes no unrecorded pass-through');
 elsif pass is null or p_document->>'marketplaceTaxState'='unknown' then
  revenue_known:=false; missing:=array_append(missing,'Marketplace pass-through');
 elsif p_document->>'marketplaceTaxState'='estimated' then estimates:=array_append(estimates,'Estimated pass-through'); end if;
 if p_document->>'feesComplete' is distinct from 'true' then fee_known:=false;missing:=array_append(missing,'Incomplete fees');end if;
 if jsonb_typeof(p_document->'fees')""")
edit("ref:=public.command63_finance_text(fee->'chargeReference'", """if fee->>'state'='unknown' or fee_amount is null then
   fee_known:=false;missing:=array_append(missing,'Fee '||ref);fee_amount:=null;
  else
   if fee->>'state'='estimated' or (method='percentage' and fee->>'actualMinor' is null) then estimates:=array_append(estimates,'Fee '||ref);end if;
   if fee->>'direction'='credit' then fee_amount:=-fee_amount;end if;
   categories:=categories||jsonb_build_object(category,coalesce((categories->>category)::numeric,0)+fee_amount);
  end if;
  charges:=charges||jsonb_build_array(jsonb_build_object('id',ref,'minor',fee_amount));
  ref:=public.command63_finance_text(fee->'chargeReference'""")
edit("fulfilment:=fulfilment+n;end if;", """fulfilment:=fulfilment+n;
   if cost->>'state'='estimated' then estimates:=array_append(estimates,k);end if;
  elsif k='other' and n is null and coalesce(cost->>'source','')='' then n:=0;
  else missing:=array_append(missing,k);n:=null;end if;
  components:=components||jsonb_build_object(k,n);""")
edit('seller_tax:=n;end if;',"""seller_tax:=n;elsif state='unreviewed' then estimates:=array_append(estimates,'Tax unreviewed');end if;""")
edit("if row->>'kind'='refund' then refunds", """if row->>'state'='estimated' then estimates:=array_append(estimates,'Adjustment');end if;
  if row->>'kind'='refund' then refunds""")
edit("adjustments:=adjustments+n;end if;end if;", """adjustments:=adjustments+n;end if;else revenue_known:=false;missing:=array_append(missing,'Adjustment');end if;""")
edit("return_credit:=n;end if;", """return_credit:=n;if row->>'state'='estimated' then estimates:=array_append(estimates,'Return');end if;
 else credit_known:=false;missing:=array_append(missing,'Return credit');end if;""")
edit("if abs(seller_gross-refunds+adjustments-fees+base)", """if row->>'state'<>'confirmed' then estimates:=array_append(estimates,'Settlement');end if;
 if fee_known and revenue_known then
  settlement_expected:=seller_gross-refunds+adjustments-fees+base;
  delta:=n-settlement_expected;
  if delta<>0 then conflicts:=array_append(conflicts,'Settlement differs');end if;
 end if;
 if abs(seller_gross-refunds+adjustments-fees+base)""")
edit("end;$function$", """if revenue_known then revenue:=seller_gross-refunds+adjustments-seller_tax;end if;
 direct:=cogs-return_credit+fees+fulfilment;
 if cardinality(missing)=0 and cardinality(conflicts)=0 then profit:=revenue-direct;end if;
 return jsonb_build_object('productRevenueMinor',products,'orderDiscountMinor',order_discount,'grossCustomerPaymentMinor',actual,
 'expectedGrossMinor',gross,'marketplaceTaxMinor',pass,'sellerRevenueMinor',revenue+seller_tax,'netRevenueMinor',revenue,
 'settlementExpectedMinor',settlement_expected,'settlementDifferenceMinor',delta,'settlementActualMinor',p_document#>'{settlement,minor}',
 'refundMinor',refunds,'fees',charges,'knownFeesMinor',fees,'feesByCategory',categories,'feesMinor',case when fee_known then fees end,
 'fulfilmentCosts',components,'cogsMinor',case when known_cogs and credit_known then cogs-return_credit end,
 'directCostsMinor',case when cardinality(missing)=0 then direct end,
 'contributionMinor',profit,'marginBps',case when revenue>0 then round(profit*10000/revenue) end,
 'partialMinor',case when cardinality(missing)>0 and cardinality(conflicts)=0 then revenue-direct end,
 'unknown',missing,'provisional',estimates,'conflicts',conflicts);
end;$function$;""")
Path('candidate.sql').write_text('begin;\n'+s+'\n'+read('core.sql')+'\ncommit;\n')
