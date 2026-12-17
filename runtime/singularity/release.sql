-- SINGULARITY. Existing grants are retained on replacement routines.
CREATE OR REPLACE FUNCTION public.nexus_outbound(p_job uuid, p_subject text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
 SET lock_timeout TO '2s'
AS $function$
declare op text; actor uuid; x jsonb; rec marketplace116a.provider_intent%rowtype; k text:=p_data->>'key';
begin
 select j.operation,c.authorizer into op,actor from marketplace116a.jobs j
 join marketplace116.automation a using(operation) join marketplace116a.capabilities c using(operation)
 join public.admin_members m on m.user_id=c.authorizer
 join marketplace116.connection s on s.env='production' and s.subject=p_subject and s.expires_at>clock_timestamp()
 where j.id=p_job and j.operation in ('Listing stock','Dispatch') and j.status='running' and j.lease_until>clock_timestamp()+interval '10 seconds' and a.enabled
 and c.evidence='NEXUS verified seller scope '||md5(p_subject) for update of j for share of a,c,m,s;
 if op is null or not marketplace116a.privacy_scope_ready() or
 not exists(select from marketplace116.automation where operation='Order import' and enabled and failures=0 and last_success>now()-interval '20 minutes')
 then raise exception 'Active verified job required' using errcode='42501';end if;
 if p_action='read' then
  return (select coalesce(jsonb_agg(v||jsonb_build_object('pending',t.id,'attemptQuantity',t.quantity,'priorRevision',t.revision,
   'canRecover',coalesce(op='Listing stock' and t.attempted_at<=now()-interval '5 minutes'
    and t.revision=v->>'revision' and t.quantity::text=v->>'quantity' and not exists
      (select from marketplace116.activity a where a.env='production' and a.action='nexus-stock-recheck' and a.data->>'intent'=t.id::text),false))),'[]')
   from marketplace116a.outbound_rows(op,p_subject) v left join marketplace116a.provider_intent t on t.operation=op and t.subject=p_subject and t.item=v->>'key' and t.confirmed_at is null);
 end if;
 if p_action='report' then
  insert into marketplace116.activity(actor,env,action,data) values(actor,'production','nexus-outbound',jsonb_build_object('operation',op,'job',p_job,'readings',case when op='Listing stock' and octet_length((p_data->'readings')::text)<14000 then p_data->'readings' end,
  'observed',case when op='Listing stock' and octet_length((p_data->'observed')::text)<2200 then p_data->'observed' end,'examined',(p_data->>'examined')::int,'confirmed',(p_data->>'confirmed')::int,'held',(p_data->>'held')::int,'aligned',coalesce((p_data->>'aligned')::int,0),'reasons',coalesce((select jsonb_object_agg(key,value) from jsonb_each(coalesce(p_data->'reasons','{}')) where (key ~ '^ack-[0-9]{1,9}$' or key in ('xml','ack','item','listing','seller','marketplace','inactive','variation','sku','quantity','transport','pending','zero','unimported','changed','claim','readback','batch')) and jsonb_typeof(value)='number'),'{}'::jsonb)));
  return 'true';
 end if;
 if p_action='attempt' or (p_action='recover' and op='Listing stock') then
  if op='Listing stock' then
   perform 1 from public.inventory where component_id=p_data->>'target' or component_id in (select b.component_id from public.assembly_bom b where b.assembly_id=p_data->>'target') order by component_id for share;
  else
   perform 1 from public.orders where id=k::uuid for share;
   perform 1 from quartermaster79.packing where order_id=k::uuid for share;
  end if;
  select v into x from marketplace116a.outbound_rows(op,p_subject) v where v->>'key'=k;
  if x is null or x->>'revision' is distinct from p_data->>'revision' or (op='Listing stock' and (x->>'target' is distinct from p_data->>'target' or x->>'quantity' is distinct from p_data->>'quantity' or (x->>'quantity')::int<1)) then return null;end if;
  if p_action='recover' then
   select * into rec from marketplace116a.provider_intent t
    where t.id=(p_data->>'pending')::uuid and t.operation=op and t.subject=p_subject and t.item=k
    and t.confirmed_at is null and t.attempted_at<=now()-interval '5 minutes'
    and t.revision=x->>'revision' and t.quantity=(x->>'quantity')::int and t.quantity between 1 and 999999
    and t.quantity::text<>p_data->>'observedAvailable' and p_data->>'observedAvailable'~'^[0-9]{1,9}$' for update;
   if not found then return null;end if;
   if exists(select from marketplace116.activity a where a.env='production' and a.action='nexus-stock-recheck'
     and a.data->>'intent'=rec.id::text) then return null;end if;
   -- Two independent prior jobs must agree with both fresh seller reads.
   if (select count(distinct a.data->>'job')>=2 and bool_and(coalesce(
         z->>'available'=p_data->>'observedAvailable' and z->>'expected'=x->>'quantity',false))
      from marketplace116.activity a cross join lateral jsonb_array_elements(
        case when jsonb_typeof(a.data->'readings')='array' then a.data->'readings' else '[]'::jsonb end) z
      where a.at>=rec.attempted_at and a.env='production' and a.action='nexus-outbound'
        and a.data->>'operation'=op and a.data->>'job'<>p_job::text and z->>'key'=k) is not true then return null;end if;
   insert into marketplace116.activity(actor,env,action,data) values(actor,'production','nexus-stock-recheck',
    jsonb_build_object('intent',rec.id,'job',p_job,'quantity',rec.quantity));
   return to_jsonb(rec.id);
  end if;
  insert into marketplace116a.provider_intent(job,operation,subject,item,revision,quantity)
   values(p_job,op,p_subject,k,x->>'revision',(x->>'quantity')::int) on conflict do nothing returning * into rec;
  return to_jsonb(rec.id);
 elsif p_action='confirm' then
  update marketplace116a.provider_intent set confirmed_at=clock_timestamp(),receipt=p_data->>'receipt'
  where id=(p_data->>'id')::uuid and subject=p_subject and operation=op and item=k and confirmed_at is null
   and ((op='Listing stock' and quantity::text=p_data->>'receipt') or
   (op='Dispatch' and revision=p_data->>'revision' and p_data->>'receipt' ~ '^[a-zA-Z0-9_.!:-]{1,120}$'))
  returning * into rec;
  return to_jsonb(rec.id is not null);
 end if;
 raise exception 'Unsupported action';
end $function$;

-- Match the two positive amounts separately. A pair is observed coverage,
-- never evidence of zero fees, a settled payout, or no future adjustments.
create or replace function marketplace116a.verified_pair(p_order uuid,p_subject text,p_ref text,p_doc jsonb)
returns boolean language sql stable set search_path='' as $$
 with evidence as materialized (
  select e.transaction_id tx,e.source src,e.attribution_state attribution,e.attributed_at
  from marketplace116.financial_evidence e
  where e.env='production' and e.subject=p_subject and e.source->>'ref'=p_ref
    and not coalesce(e.source->>'kind'='SHIPPING_LABEL' and e.source->>'type'='Postage'
      and not marketplace116.d4_is_ad(e.source) and e.attribution_state<>'conflict',false)
 ), matched as (
  select f->>'category' category,tx
  from jsonb_array_elements(case when jsonb_typeof(p_doc->'fees')='array' then p_doc->'fees' else '[]'::jsonb end) f
  join evidence on f->>'source'='Signed eBay Finances evidence · '||tx
  where f->>'direction'='charge' and f->>'method'='fixed' and f->>'state'='confirmed'
   and f->>'id'='ebay116-'||(f->>'category') and f->'includes'='[]'::jsonb
   and f->>'chargeReference'='ebay116:'||(f->>'category')||':'||tx and coalesce(f->>'reverses','')=''
   and src->>'id'=tx and tx~'^[A-Za-z0-9_-]{1,120}$' and jsonb_typeof(src->'amount')='number'
   and src->>'amount'~'^[1-9][0-9]{0,8}$' and src->'amount'=f->'actualMinor' and f->>'amountMinor' is null
   and ((f->>'category'='marketplace' and src->>'kind'='SALE' and src->>'direction'='CREDIT'
      and src->>'type'='Transaction fees' and not marketplace116.d4_is_ad(src)
      and src->>'status' in ('PAYOUT','FUNDS_ON_HOLD','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED')
      and attribution in ('legacy','verified'))
    or (f->>'category'='advertising' and src->>'kind'='NON_SALE_CHARGE' and src->>'direction'='DEBIT'
      and src->>'type'='Ad fee' and src->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE')
      and src->>'status' in ('PAYOUT','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED')
      and attribution='verified' and attributed_at is not null))
   and not exists(select from public.order_financial_records f2 cross join lateral jsonb_array_elements(f2.document->'fees') other
     where f2.order_id<>p_order and (lower(other->>'chargeReference') in
        (lower('ebay116:marketplace:'||tx),lower('ebay116:advertising:'||tx),lower('ebay116:credit:'||tx))
      or (other->>'source' like 'Signed eBay Finances evidence · %' and tx=any(array(
        select trim(x) from regexp_split_to_table(split_part(other->>'source',' · ',2),',') x)))))
 )
 select coalesce(p_doc->>'currency'='GBP' and jsonb_array_length(p_doc->'fees')=2
   and (select count(*) from evidence)=2 and count(distinct category)=2 and count(distinct tx)=2,false) from matched
$$;
revoke all on function marketplace116a.verified_pair(uuid,text,text,jsonb) from public,anon,authenticated;

CREATE OR REPLACE FUNCTION eclipse_finance.nexus_b1_row(o orders)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 f public.order_financial_records%rowtype;
 basis text:=public.command63_finance_basis(o);
 classified boolean:=exists(select from watchtower_b.test_orders where order_id=o.id);
 archived boolean:=exists(select from marketplace116a.order_archive where order_id=o.id);
 paired boolean:=false; result jsonb; doc jsonb; calc jsonb; ad_policy text; problems text[]:='{}'; idx int:=0;
 item jsonb; ln jsonb; exact jsonb; frozen jsonb; estimates jsonb; pick jsonb;
 micro numeric; quantity int; pid text; sku text; provenance text; confirmed boolean;
 material boolean; aggregate_trace boolean; material_minor numeric;
 material_total numeric; required_fee text; fee_gaps text[]:='{}'; restricted boolean; traces jsonb:='[]'; a jsonb; key text;
 pack quartermaster79.packing%rowtype; post quartermaster79.postage_evidence%rowtype;
 hist quartermaster79.historical_packaging%rowtype; src jsonb; costs jsonb:='{}';
 blank jsonb:='{"state":"unknown","minor":null,"source":""}';
begin
 select * into f from public.order_financial_records where order_id=o.id;
 result:=jsonb_build_object('orderId',o.id,'reference',o.reference,'currency',o.currency,'channel',o.sales_channel,
 'policyVersion','nexus-b1.1','orderBasisHash',basis,'savedFinanceRevision',coalesce(f.revision,0),
 'savedBasis',f.order_basis_hash,'savedDocument',f.document,'classifiedTest',classified,'archived',archived,
 'payment',o.payment_status,'total',o.total_pence,'refund',o.refunded_pence,'items',(select jsonb_agg(jsonb_build_object('sku',v->'sku','quantity',v->'quantity','lineTotal',v->'lineTotal',
 'productId',coalesce(v->>'productId',v#>>'{snapshot,componentId}',v#>>'{snapshot,assemblyId}')) order by n)
 from jsonb_array_elements(o.items) with ordinality as t(v,n)));
 if o.payment_status is null or o.payment_status not in ('paid','partially_refunded','refunded') or
 (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null)) then
  return (result-'savedDocument'-'items')||'{"kind":"notApplicable","reason":"No verified payment"}'::jsonb;
 end if;
 if o.currency is distinct from 'GBP' or (f.order_id is not null and f.order_basis_hash is distinct from basis) or (classified and (o.sales_channel not in ('DIRECT','WEBSITE')
   or exists(select from marketplace116.link where order_id=o.id) or exists(select from marketplace116a.buyer_links where order_id=o.id))) then
  return result||'{"kind":"review","reason":"Currency, classification or saved basis requires reconciliation"}'::jsonb;
 end if;
 doc:=f.document;
 if doc is null then
  select jsonb_build_object('policyVersion','marketplace-contribution-v2','currency','GBP',
   'lines',jsonb_agg(jsonb_build_object('id','line-'||(i-1),'label',left(x->>'name',500),
    'productId',coalesce(x->>'productId',x#>>'{snapshot,componentId}',x#>>'{snapshot,assemblyId}',''),
    'quantity',x->'quantity','unitPriceMinor',x->'unitPrice','priceBasis','net',
    'discountMinor',case when o.sales_channel='WEBSITE' and (x#>>'{snapshot,pricing,unitDiscount}')::numeric=
    (x#>>'{snapshot,pricing,originalUnitPrice}')::numeric-(x->>'unitPrice')::numeric then
     (x#>>'{snapshot,pricing,unitDiscount}')::numeric*(x->>'quantity')::int else 0 end,
    'unitCostMicro',null,'costState','unknown','costSource','') order by i),
   'discount',jsonb_build_object('kind','none','minor',0,'percentage',''),'postageMinor',o.delivery_pence,
   'actualPaidMinor',o.total_pence,'paymentBreakdownBasis','customer_gross',
   'marketplaceTaxMinor',case when o.sales_channel='WEBSITE' then 0 end,
   'marketplaceTaxState',case when o.sales_channel='WEBSITE' then 'confirmed' else 'unknown' end,
   'marketplaceTaxSource','Website channel only has no marketplace pass-through',
   'fees','[]'::jsonb,'feesComplete',false,'costs',jsonb_build_object('shipping',blank,'packaging',blank,'other',blank,'labour',jsonb_build_object('state','excluded')),
   'tax',jsonb_build_object('state','unreviewed','minor',null,'source',''),
   'adjustments',case when o.refunded_pence>0 then jsonb_build_array(jsonb_build_object('id','recorded-refund','kind','refund',
    'minor',o.refunded_pence,'state','confirmed','source','Recorded order refund')) else '[]'::jsonb end)
  into doc from jsonb_array_elements(o.items) with ordinality t(x,i);
 end if;
 -- Strict service reads. Errors propagate to the unavailable state.
 a:=ironclad69.nexus_acquisition(o,doc);
 doc:=a->'document';traces:=a->'traces';
 problems:=problems||array(select jsonb_array_elements_text(a->'issues'));
 costs:=quartermaster79.nexus_fulfilment(o);
 problems:=problems||array(select jsonb_array_elements_text(costs->'issues'));
 foreach key in array array['packaging','shipping'] loop
  src:=costs->key; a:=doc->'costs'->key;
  if src->>'state' in ('confirmed','estimated') then
   if a->>'state'='unknown' and not(key='packaging' and doc?'fulfilmentSnapshot') then doc:=jsonb_set(doc,array['costs',key],src);
   elsif a->'minor' is distinct from src->'minor' then problems:=array_append(problems,'Saved '||key||' differs from QUARTERMASTER');end if;
  end if;
 end loop;
 -- Every supported channel requires a transaction charge or documented
 -- zero. DIRECT accepts a payment fee or an evidenced marketplace selling fee.
 foreach required_fee in array (case when o.sales_channel='EBAY'
   then array['marketplace','advertising'] else array['payment'] end) loop
  if not exists (
   select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge' and fee->>'state' in ('confirmed','estimated')
     and (fee->>'category'=required_fee or (fee->'includes') ? required_fee
      or (o.sales_channel='DIRECT' and required_fee='payment' and fee->>'category'='marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor') is not null
      or (fee->>'method'='percentage' and nullif(fee->>'percentage','') is not null))
  ) then
   fee_gaps:=array_append(fee_gaps,'Missing '||required_fee||' charge coverage');
  end if;
 end loop;
 -- D4C independently reconciles recorded advertising evidence; the calculation policy distinguishes missing proof from contradictions.
 if o.sales_channel='EBAY' then
  a:=marketplace116.d4c_ad_preview(o.id,doc);
  result:=result||jsonb_build_object('advertisingEvidence',a);
  -- Recorded charges remain usable for provisional operational profitability.
  -- Missing independent attribution is not itself a conflicting amount.
  ad_policy:=eclipse_finance.nexus_ad_policy(o.id,doc,a);
  if ad_policy='provisional' and a->>'status'='linked-amount' and doc->'feesComplete'='false'::jsonb
    and o.payment_status='paid' and o.status<>'cancelled' and coalesce(o.refunded_pence,0)=0
    and not archived and not classified and cardinality(fee_gaps)=0 and cardinality(problems)=0 then
   select exists(select from marketplace116.link l join marketplace116.connection c
     on c.env=l.env and c.subject=l.subject and c.expires_at>now()
     where l.order_id=o.id and l.env='production' and l.ref=o.external_reference
      and marketplace116a.privacy_order_clear(o.id)
      and marketplace116a.verified_pair(o.id,l.subject,l.ref,doc)) into paired;
  end if;
  result:=result||jsonb_build_object('advertisingEvidence',a||jsonb_build_object('calculationPolicy',ad_policy,'observedPair',paired));
  if ad_policy='hold' then
   problems:=array_append(problems,'Advertising evidence conflicts or recorded fee is invalid');
  end if;
 end if;
 -- A calculation-only copy lets ECLIPSE total the two evidenced charges.
 -- The stored and returned document, reconciliation flags and settlement stay unchanged.
 -- Always mark this estimate provisional, even when all other costs are confirmed.
 calc:=eclipse_finance.nexus_b1_calc(case when paired then jsonb_set(doc,'{feesComplete}','true'::jsonb) else doc end,o.items,o.currency);
 if ad_policy='provisional' then calc:=calc||jsonb_build_object('provisional',(calc->'provisional')||jsonb_build_array(case when paired then 'Signed transaction and advertising fees matched. Final coverage pending' else 'Recorded eBay advertising fees; independent attribution/coverage pending' end));end if;
 -- Provider evidence of zero needs a verified completeness contract, which
 -- the held provider adapter does not yet supply. Accept audited manual
 -- statement references and preserve generic legacy zeros as unresolved.
 if exists(select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge'
     and (fee->>'category'='advertising' or (fee->'includes') ? 'advertising'
          or fee->>'category' in ('payment','marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor')='0' or exists(
      select from jsonb_array_elements(calc->'fees') amount
      where amount->>'id'=fee->>'id' and amount->>'minor'='0'))
     and (fee->>'state' is distinct from 'confirmed' or fee->>'actualMinor' is distinct from '0'
       or doc->>'feesComplete' is distinct from 'true'
       or coalesce(fee->>'source','') !~ '^Admin verified zero fee against: [A-Za-z0-9][A-Za-z0-9 /._#-]{5,119}$'
       or coalesce(jsonb_array_length(fee->'includes'),0)<>0)) then
  fee_gaps:=array_append(fee_gaps,'Zero fee requires a specific statement or receipt reference');
 end if;
 if (calc->>'refundMinor')::numeric<>coalesce(o.refunded_pence,0) or
    (o.payment_status='refunded' and o.refunded_pence is distinct from o.total_pence) or
    (o.payment_status='partially_refunded' and (coalesce(o.refunded_pence,0)<=0 or o.refunded_pence>=o.total_pence)) or (doc->>'actualPaidMinor')::numeric<>o.total_pence then
  problems:=array_append(problems,'Payment or refund differs from order');end if;
 if cardinality(fee_gaps)>0 then
  calc:=calc||jsonb_build_object('unknown',(calc->'unknown')||to_jsonb(fee_gaps),
   'partialMinor',coalesce(nullif(calc->'partialMinor','null'::jsonb),calc->'contributionMinor'),
   'directCostsMinor',null,'feesMinor',null,'contributionMinor',null,'marginBps',null);
 end if;
 -- Retain a null compatibility member until all clients remove the obsolete diagnostic.
 calc:=calc||jsonb_build_object('materialOnlyMinor',null);
 calc:=calc||jsonb_build_object('transactionMinor',(select case when bool_and(c->>'minor' is not null) then sum((c->>'minor')::bigint) end
   from jsonb_array_elements(calc->'fees') c join jsonb_array_elements(doc->'fees') x on x->>'id'=c->>'id'
   where x->>'category' in ('marketplace','payment')),
  'discountDisplayMinor',case when doc#>>'{discount,kind}'='included' then (doc#>>'{discount,minor}')::bigint
  else (calc->>'orderDiscountMinor')::bigint end + (select sum(coalesce((x->>'discountMinor')::bigint,0)) from jsonb_array_elements(doc->'lines') x));
 if cardinality(problems)>0 then calc:=calc||jsonb_build_object('conflicts',(calc->'conflicts')||to_jsonb(problems),'contributionMinor',null,'partialMinor',null,'marginBps',null);end if;
 return result||jsonb_build_object('document',doc,'calculation',calc,'acquisition',traces,'fulfilment',costs,
 'kind',case when calc->'conflicts'<>'[]' then 'review' when calc->'unknown'<>'[]' then case when calc->>'partialMinor' is null then 'unknown' else 'partial' end
 when calc->'provisional'<>'[]' then 'estimated' else 'complete' end);
exception when insufficient_privilege then raise;
 when others then return result||jsonb_build_object('kind','unavailable','reason','Evidence read or validation failed ('||SQLSTATE||'). Refresh and review source.');
end $function$;

CREATE OR REPLACE FUNCTION public.command63_financial_nexus(p_order_ids uuid[] DEFAULT NULL::uuid[], p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_expected text DEFAULT NULL::text, p_cursor_day date DEFAULT NULL::date, p_cursor_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare
 actor uuid:=public.command63_finance_actor(); report boolean:=p_order_ids is null;
 scope jsonb; rec jsonb; digest text; rows jsonb:='[]'; revision text; groups jsonb; used int:=0;
begin
 if report then
  if p_from is null or p_to is null then raise exception 'Choose a reporting period' using errcode='22023';end if;
  scope:=public.omniscience92_scope(p_from,p_to);
  if (scope->>'orders')::int>500 then raise exception 'Reduce period to 500 sales' using errcode='54000';end if;
 elsif p_from is not null or p_to is not null or cardinality(p_order_ids) not between 1 and 100
 or cardinality(p_order_ids)<>(select count(distinct id) from unnest(p_order_ids) id) then
  raise exception 'Choose 1–100 distinct orders' using errcode='22023';
 end if;
 for rec in select eclipse_finance.nexus_b1_row(o) from public.orders o
 where (not report and o.id=any(p_order_ids)) or (report and o.payment_status in ('paid','partially_refunded','refunded')
 and case when o.sales_channel='WEBSITE' then (o.paid_at at time zone 'Europe/London')::date
 else coalesce(o.order_date,(o.created_at at time zone 'Europe/London')::date) end between p_from and p_to)
 order by o.id limit 501 loop
  digest:=encode(sha256(convert_to(rec::text,'UTF8')),'hex');
  if report then
   rec:=(rec-'savedDocument'-'items'-'document'-'acquisition'-'fulfilment'-'calculation')||jsonb_build_object(
    'contribution',rec#>'{calculation,contributionMinor}','partial',rec#>'{calculation,partialMinor}',
    'acquisition',rec#>'{calculation,cogsMinor}','estimatedCost',exists(select from jsonb_array_elements(rec#>'{document,lines}') l where l->>'costState'='estimated'));
  end if;
  rec:=rec||jsonb_build_object('evidenceVersion',digest);
  used:=used+octet_length(rec::text);
  if used>4194304 then raise exception 'Reduce order scope' using errcode='54000';end if;
  rows:=rows||jsonb_build_array(rec);
 end loop;
 if jsonb_array_length(rows)<>coalesce(cardinality(p_order_ids),(scope->>'orders')::int) then raise exception 'Order scope changed. Reload' using errcode='PT409';end if;
 revision:=encode(sha256(convert_to(coalesce(scope::text,'')||rows::text,'UTF8')),'hex');
 if p_expected is not null and revision<>p_expected then raise exception 'Evidence changed. Reload' using errcode='PT409';end if;
 if report then
  select coalesce(jsonb_agg(to_jsonb(g) order by currency),'[]') into groups from (
   select r->>'currency' currency,count(*) orders,count(r->>'acquisition') "acquisitionKnown",
    count(*) filter(where (r->>'estimatedCost')::boolean and r->>'acquisition' is not null) "acquisitionEstimated",
    sum((r->>'acquisition')::bigint) "acquisitionMinor",
    count(*) filter(where r->>'kind'='complete') complete,count(*) filter(where r->>'kind'='estimated') estimated,
    count(*) filter(where r->>'kind'='partial') partial,count(*) filter(where r->>'kind'='review') review,
    count(*) filter(where r->>'kind'='unavailable') unavailable,count(*) filter(where r->>'kind' in ('notApplicable','unknown')) "unknown",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='complete') "completeMinor",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='estimated') "estimatedMinor"
   from jsonb_array_elements(rows) r where r->>'classifiedTest'='false' and r->>'archived'='false' group by 1) g;
 end if;
 return jsonb_build_object('version',1,'observedAt',statement_timestamp(),'scopeRevision',revision,
  'page',case when report then public.omniscience74_orders(p_from,p_to,p_cursor_day,p_cursor_id) end,'ledgerRevision',scope->'revision','records',rows,'groups',groups);
end $function$;

-- One bounded Admin read. Figures come from the existing scheduler, receipt
-- registry and inventory pool, without copying order or customer data.
create or replace function public.nexus_exceptions()
returns jsonb language plpgsql stable security definer set search_path='' set statement_timeout='6s' as $$
declare jobs jsonb; pools jsonb;
begin
 perform public.command63_finance_actor();
 with expected(operation) as (values('Order retrieval'),('Order import'),('Financial retrieval'),
    ('Financial reconciliation'),('Listing stock'),('Dispatch'))
 select jsonb_agg(jsonb_build_object('operation',e.operation,'state',case
     when a.enabled is null then 'unavailable' when not a.enabled then 'disabled'
     when a.failures>0 or a.last_error is not null then 'retry'
     when a.last_success is null then 'awaiting first run'
     when a.next_due is null or a.last_success<now()-make_interval(mins=>greatest(15,3*a.minutes::int)) then 'overdue'
     else 'current' end,'pending',(select count(*) from marketplace116a.provider_intent t
      where t.operation=e.operation and t.confirmed_at is null))
      order by e.operation) into jobs from expected e left join marketplace116.automation a using(operation);
 with current_stock as materialized (
   select ironclad69.nexus_stock(i.component_id) j from public.inventory i
    join public.components c on c.id=i.component_id where c.active and i.quantity<>0
 )
 select jsonb_build_object('balance',count(*) filter(where j->>'balanceDelta' is distinct from '0'
    or j->>'reservationIntegrity' is distinct from 'consistent'),
    'cost',count(*) filter(where j->>'balanceDelta'='0' and j->>'coverage' in ('partial','unknown'))) into pools from current_stock;
 return jsonb_build_object('jobs',jobs,'pools',pools);
end $$;
revoke all on function public.nexus_exceptions() from public,anon,authenticated;
grant execute on function public.nexus_exceptions() to authenticated;
