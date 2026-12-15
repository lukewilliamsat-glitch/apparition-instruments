-- Definition-only recovery reference; not a complete database backup or standalone rollback.
-- eclipse_finance.nexus_b1_row(public.orders); MD5 5dce6280947d2ae8710695349c80adfb; ACL {postgres=X/postgres}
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
 result jsonb; doc jsonb; calc jsonb; problems text[]:='{}'; idx int:=0;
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
 exact:=public.ironclad69_cost_read(o.id);
 select w.costs into frozen from ironclad69.order_average_cost w where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'));
 if jsonb_typeof(exact) is distinct from 'array' then raise exception 'Missing acquisition response';end if;
 for ln in select value from jsonb_array_elements(doc->'lines') loop
  item:=o.items->idx; pid:=ln->>'productId';sku:=item->>'sku';quantity:=(ln->>'quantity')::int;
  restricted:=coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId'],false) or item ?| array['exactUnitIds','matchedSetId'];
  confirmed:=false;micro:=null;provenance:=null;
  select jsonb_agg(r) into a from jsonb_array_elements(exact) r where (r->>'line_index')::int=idx;
  pick:=a->0;
  if jsonb_array_length(a)>1 or (pick is not null and ((pick->>'component_id') is distinct from pid or
   (pick->>'quantity')::int is distinct from quantity or coalesce(pick->>'basis','') not in ('allocated_batch','verified_physical_trace'))) then
    problems:=array_append(problems,'Ambiguous allocation '||idx);
  elsif pick is not null then
   micro:=round(coalesce((pick->>'line_cost_minor')::numeric*10000/quantity,
    (pick->>'batch_total_minor')::numeric*10000/(pick->>'batch_quantity')::numeric));
   confirmed:=pick->>'basis'='verified_physical_trace';
   provenance:=pick->>'basis';
   if micro is null then problems:=array_append(problems,'Incomplete allocation '||idx);end if;
  elsif not restricted and ln->>'costState'='unknown' then
   select r into pick from jsonb_array_elements(frozen) r where (r->>'line_index')::int=idx;
   if pick is null and item->>'type'='component' and item->>'currency'='GBP'
    and item#>>'{snapshot,sku}'=sku and item#>>'{snapshot,componentId}'=pid and item#>'{snapshot,stockRequirements}' is null
    and (sku ~ '^AI-[A-Z0-9-]+-S01$' or (pid=sku and pid in ('bleed-cap','bleed-duncan','bleed-premium','bleed-prs','cde-022','cde-047','cde-715p-600'))
     or ('{"AI-TB-CLASSIC-1NF":"bleed-cap","AI-TB-DUNCAN-1NF-150K":"bleed-duncan","AI-TB-PREMIUM-225P-1NF-150K":"bleed-premium","AI-TB-PRS-180PF":"bleed-prs"}'::jsonb->>sku)=pid) then
    estimates:=coalesce(estimates,ironclad69.average_order_lines(o.items,null,true));
    select r into pick from jsonb_array_elements(estimates) r where (r->>'line_index')::int=idx;
    provenance:='current weighted estimate';
   else provenance:='frozen weighted estimate';end if;
   if pick is not null and pick->>'component_id'=pid and (pick->>'quantity')::int=quantity then
    micro:=(pick->>'unit_micro')::numeric;
   elsif pick is not null then problems:=array_append(problems,'Weighted identity mismatch '||idx);end if;
  end if;
  -- A constituent digest cannot identify individual source batches. If any
  -- BOM constituent has untyped opening evidence, fail closed on landed cost.
  aggregate_trace:=coalesce(pick->>'batch_id' like 'constituents:%',false);
  material:=exists(select from ironclad69.opening_evidence e join ironclad69.batches b on b.id=e.batch_id
   where (b.component_id=pid or exists(select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') part where part->>'componentId'=b.component_id))
   and (not confirmed or aggregate_trace or b.id::text=pick->>'batch_id'));
  if ln->>'costState'='unknown' and micro is not null then
   confirmed:=confirmed and not material;
   if material then provenance:='Opening basis unverified, possibly material only';end if;
   ln:=ln||jsonb_build_object('unitCostMicro',micro,'costState',case when confirmed then 'confirmed' else 'estimated' end,
    'costSource','IRONCLAD '||provenance,'costProvenance',jsonb_build_object('basis',case when confirmed then 'historical_snapshot' else 'current_estimate' end));
  elsif confirmed and micro is distinct from (ln->>'unitCostMicro')::numeric then
   problems:=array_append(problems,'Saved cost differs from exact allocation '||idx);
  end if;
  material_minor:=null;
  if concat_ws(' ',ln->>'costSource',ln#>>'{costProvenance,notes}') ~* 'material[ -]only|raw[ -]materials?' then
   material_minor:=round((ln->>'unitCostMicro')::numeric*quantity/10000);
   if material_minor is not null then material_total:=coalesce(material_total,0)+material_minor;end if;
   provenance:='Material only; full landed acquisition unknown';
  elsif (material and (ln->>'costSource' like 'IRONCLAD %' or aggregate_trace))
    or (aggregate_trace and coalesce(jsonb_array_length(item#>'{snapshot,stockRequirements}'),0)=0) then
   provenance:='Opening or constituent landed provenance unverified';
  end if;
  if provenance in ('Material only; full landed acquisition unknown','Opening or constituent landed provenance unverified') then
   ln:=ln||jsonb_build_object('costState','unknown','unitCostMicro',null,'costSource',provenance,
    'costProvenance',jsonb_build_object('basis','unknown'));
  end if;
  traces:=traces||jsonb_build_array(jsonb_build_object('line',idx,'materialOnlyMinor',material_minor,'source',ln->>'costSource','basis',coalesce(provenance,ln#>>'{costProvenance,basis}','saved or unknown'),'batch',pick->'batch_id','allocationDigest',encode(sha256(convert_to(pick::text,'UTF8')),'hex')));
  doc:=jsonb_set(doc,array['lines',idx::text],ln);idx:=idx+1;
 end loop;
 select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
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
 if exists(select from jsonb_array_elements(doc->'fees') fee
   where (fee->>'category'='advertising' or (fee->'includes') ? 'advertising')
   and coalesce(fee->>'source','') like 'Signed eBay Finances evidence%') then
  problems:=array_append(problems,'Signed advertising attribution requires reconciliation');
 end if;
 calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);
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
 calc:=calc||jsonb_build_object('materialOnlyMinor',material_total);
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

-- public.ironclad69_weighted(text[]); MD5 9df61d954663b0f37c2ec384cc796fa9; ACL {postgres=X/postgres,authenticated=X/postgres}
CREATE OR REPLACE FUNCTION public.ironclad69_weighted(p_components text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform ironclad69.actor();
 if cardinality(p_components)>100 then raise exception 'Select at most 100 components' using errcode='22023';end if;
 return (select coalesce(jsonb_object_agg(id,ironclad69.weighted_pool(id)),'{}') from
   (select distinct id from unnest(p_components) id where length(id) between 1 and 100) selected);
end $function$;

-- public.command63_financial_evidence(uuid); MD5 5b55b1686e27bb59effdd2161063961d; ACL {postgres=X/postgres,authenticated=X/postgres}
CREATE OR REPLACE FUNCTION public.command63_financial_evidence(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare
 actor uuid:=public.command63_finance_actor();
 o public.orders%rowtype;
 k quartermaster79.packing%rowtype;
 p quartermaster79.postage_evidence%rowtype;
 h quartermaster79.historical_packaging%rowtype;
 result jsonb; acquisition_rows jsonb; estimate_rows jsonb;
begin
 select * into o from public.orders where id=p_order_id;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then
  raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';
 end if;
 select * into k from quartermaster79.packing where order_id=p_order_id and state='packed';
 select * into p from quartermaster79.postage_evidence where order_id=p_order_id;
 select * into h from quartermaster79.historical_packaging where order_id=p_order_id;

 begin
  acquisition_rows:=public.ironclad69_cost_read(p_order_id);
 exception when others then
  acquisition_rows:='[]'::jsonb;
 end;
 begin
  estimate_rows:=ironclad69.average_order_lines(o.items,null,true);
 exception when others then
  estimate_rows:='[]'::jsonb;
 end;
 result:=jsonb_build_object('version',1,'orderId',p_order_id,'orderBasisHash',public.command63_finance_basis(o),
  'acquisition',acquisition_rows,
  'weighted',(select costs from ironclad69.order_average_cost where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'))),
  'estimate',estimate_rows,
  'packaging',case when k.actual_material_minor is not null then jsonb_build_object('minor',k.actual_material_minor,'state','confirmed',
    'source','QUARTERMASTER packing '||k.order_id||' batch '||k.purchase_id)
   when h.packaging_minor is not null then jsonb_build_object('minor',h.packaging_minor,'state',h.cost_state,
     'source','QUARTERMASTER historical packaging '||h.order_id) else null end,
  'shipping',case when p.minor is not null then jsonb_build_object('minor',p.minor,'state','confirmed','source','QUARTERMASTER postage '||p.id)
   when h.postage_minor is not null then jsonb_build_object('minor',h.postage_minor,'state','confirmed',
     'source','QUARTERMASTER historical postage '||h.order_id) else null end);
 if octet_length(result::text)>120000 then raise exception 'Order cost evidence exceeds bounds';end if;
 return result;
end $function$;

-- public.marketplace116_server(uuid,text,text,jsonb); MD5 88c529620d0b03b426e67998e3376b8d; ACL {postgres=X/postgres,service_role=X/postgres}
CREATE OR REPLACE FUNCTION public.marketplace116_server(p_actor uuid, p_env text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare account marketplace116.connection%rowtype; saved jsonb; key_id uuid; local_id uuid; provider_ref text;
 mapping marketplace116.mapping%rowtype; observed boolean; current_form uuid;
begin
 if p_env not in ('sandbox','production') or not exists(select 1 from public.admin_members where user_id=p_actor)
    or octet_length(p_data::text)>100000 then raise exception 'Admin required' using errcode='42501';end if;
 select * into account from marketplace116.connection where env=p_env;
 case p_action
 when 'connection' then
  return jsonb_build_object('subject',account.subject,'seller',account.seller,'expiresAt',account.expires_at);
 when 'token' then
  if account.expires_at>now() then return (select to_jsonb(decrypted_secret) from vault.decrypted_secrets where id=account.secret);end if;
  return null;
 when 'consentStart' then
  delete from marketplace116.consent where expires_at<now() or (actor=p_actor and env=p_env);
  insert into marketplace116.consent values(p_data->>'hash',p_actor,p_env,now()+interval '10 minutes');
  return 'true';
 when 'consentTake' then
  delete from marketplace116.consent where actor=p_actor and env=p_env and hash=p_data->>'hash' and expires_at>now();
  return to_jsonb(found);
 when 'bind' then
  perform pg_advisory_xact_lock(hashtextextended('marketplace116-connect-'||p_env,0));
  select * into account from marketplace116.connection where env=p_env for update;
  if account.subject is not null and account.subject<>p_data->>'subject' then raise exception 'Seller identity changed' using errcode='42501';end if;
  key_id:=account.secret;
  if key_id is null then key_id:=vault.create_secret(p_data->>'refresh',null,'MARKETPLACE OAuth refresh');
  else perform vault.update_secret(key_id,p_data->>'refresh');end if;
  insert into marketplace116.connection values(p_env,p_data->>'subject',p_data->>'seller',key_id,(p_data->>'expiresAt')::timestamptz)
   on conflict(env) do update set seller=excluded.seller,expires_at=excluded.expires_at;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'seller-consent','{}');
  return 'true';
 when 'overview' then
  return jsonb_build_object('seller',account.seller,'expiresAt',account.expires_at,
    'catalogue',(select jsonb_agg(to_jsonb(t) order by t.listing,t.sku) from marketplace116.catalogue t),
    'mappings',(select coalesce(jsonb_agg(to_jsonb(t)-'subject'),'[]') from (select * from marketplace116.mapping where env=p_env and subject=account.subject limit 250)t),
    'automation',(select jsonb_agg(to_jsonb(t) order by operation) from marketplace116.automation t),
    'sync',(select to_jsonb(t)-'lease_until' from marketplace116.sync_state t where env=p_env),
    'activity',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select at,action,data from marketplace116.activity where env=p_env order by id desc limit 30)t),
    'notifications',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from
      (select n.*,o.reference from marketplace116.notification n join public.orders o on o.id=n.order_id
       where p_env='production' order by n.added_at desc limit 100)t));
 when 'locals' then
  if p_env<>'production' then return '[]';end if;
  return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
   select id,reference,external_reference,order_date,payment_status,status,total_pence,subtotal_pence,delivery_pence,refunded_pence
   from public.orders where sales_channel='EBAY' and (not(p_data?'refs') or external_reference_key in(select lower(value) from jsonb_array_elements_text(p_data->'refs')))
   order by order_date desc nulls last,id limit 250)t);
 when 'mapping' then
  if account.subject is null or coalesce(p_data->>'listing','')!~'^[0-9]{6,20}$' or
    length(coalesce(p_data->>'sku',''))>100 or jsonb_typeof(p_data->'active') is distinct from 'boolean'
    then raise exception 'Valid listing and seller required';end if;
  if not ((p_data->>'kind'='component' and exists(select 1 from public.components where id=p_data->>'target' and active and individually))
    or (p_data->>'kind'='assembly' and exists(select 1 from public.assemblies where id=p_data->>'target' and active and kind<>'wiring-kit')))
    then raise exception 'Choose an active eligible product';end if;
  if exists(select 1 from marketplace116.catalogue where listing=p_data->>'listing' and units>1
    and (coalesce(p_data->>'sku','')='' or lower(sku)=lower(p_data->>'sku'))) then raise exception 'Measured set required';end if;
  insert into marketplace116.mapping(env,subject,listing,sku,kind,target,active)
   values(p_env,account.subject,p_data->>'listing',lower(coalesce(p_data->>'sku','')),p_data->>'kind',p_data->>'target',(p_data->>'active')::boolean)
   on conflict(env,subject,listing,sku) do update set kind=excluded.kind,target=excluded.target,active=excluded.active,revision=marketplace116.mapping.revision+1
   where marketplace116.mapping.revision=(p_data->>'revision')::integer returning * into mapping;
  if mapping.target is null then raise exception 'Mapping changed, refresh first' using errcode='40001';end if;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'mapping',to_jsonb(mapping)-'subject');
  return to_jsonb(mapping)-'subject';
 when 'syncStart' then
  insert into marketplace116.sync_state(env,lease_until) values(p_env,now()+interval '90 seconds')
   on conflict(env) do update set lease_until=excluded.lease_until where coalesce(marketplace116.sync_state.lease_until,'-infinity')<now();
  return to_jsonb(found);
 when 'syncEnd' then
  update marketplace116.sync_state set lease_until=null,
   last_success=case when (p_data->>'ok')::boolean then now() else last_success end,
   through_at=case when (p_data->>'ok')::boolean then greatest(through_at,(p_data->>'through')::timestamptz) else through_at end
   where env=p_env;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'order-read',p_data);
  return 'true';
 when 'dispatchObserved' then
  if p_env<>'production' or account.subject is null then return 'false';end if;
  provider_ref:=p_data->>'ref';
  select id into local_id from public.orders where sales_channel='EBAY' and external_reference_key=lower(provider_ref);
  if local_id is null then return 'false';end if;
  perform pg_advisory_xact_lock(hashtextextended('marketplace116-dispatch:'||provider_ref,0));
  select fulfilled into observed from marketplace116.observed_dispatch t where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
  if p_data->'fulfilled'='true' and observed=false then
   insert into marketplace116.notification(order_id,provider_ref) values(local_id,provider_ref) on conflict do nothing;
   if found then
    update marketplace116.observed_dispatch t set fulfilled=true where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
    return 'true';
   end if;
  end if;
  insert into marketplace116.observed_dispatch values(p_env,account.subject,provider_ref,(p_data->>'fulfilled')::boolean)
    on conflict do nothing;
  return 'false';
 when 'defer' then
  update marketplace116.notification set status='deferred' where p_env='production' and order_id in
   (select value::uuid from jsonb_array_elements_text(p_data->'ids'));
  return 'true';
 when 'import' then
  if p_env<>'production' or account.subject is null or account.expires_at<=now()
    or p_data->>'subject' is distinct from account.subject then raise exception 'Verified production seller required' using errcode='42501';end if;
  provider_ref:=p_data#>>'{order,externalReference}';
  perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(provider_ref),0));
  select t.order_id into local_id from marketplace116.link t where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
  if local_id is null then
   select id into local_id from public.orders where sales_channel='EBAY' and external_reference_key=lower(p_data->>'legacy');
  end if;
  if local_id is not null then return (select jsonb_build_object('id',id,'reference',reference,'duplicate',true) from public.orders where id=local_id);end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  saved:=public.create_external_order(p_data->'order');local_id:=(saved->>'id')::uuid;
  if saved->'duplicate'='true' then return saved;end if;
  update public.orders set delivery=p_data->'delivery' where id=local_id;
  insert into marketplace116.link values(p_env,account.subject,provider_ref,local_id,p_data->'evidence');
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'order-import',saved);
  return saved;
 when 'financialStage' then
  if account.subject is null then raise exception 'Verified seller required';end if;
  if jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>400 then raise exception 'Invalid finance evidence';end if;
  insert into marketplace116.financial_evidence(env,subject,transaction_id,source)
   select p_env,account.subject,r->>'id',r from jsonb_array_elements(p_data->'rows') r
   on conflict(env,subject,transaction_id) do update set source=excluded.source,observed_at=now();
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'finances-read',jsonb_build_object('transactions',jsonb_array_length(p_data->'rows')));
  return 'true';
 when 'financeRecord' then
  if p_env<>'production' or account.subject is null then raise exception 'Verified production seller required';end if;
  local_id:=(p_data->>'id')::uuid;
  select external_reference into provider_ref from public.orders where id=local_id and sales_channel='EBAY';
  if provider_ref is null then raise exception 'Existing exact eBay order required';end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  return jsonb_build_object('book',public.command63_financial_read(local_id),'ref',provider_ref,'evidence',
   (select coalesce(jsonb_agg(source),'[]') from marketplace116.financial_evidence
      where env=p_env and subject=account.subject and source->>'ref'=provider_ref and observed_at>now()-interval '20 minutes'));
 when 'financeSave' then
  if p_env<>'production' or account.subject is null then raise exception 'Verified production seller required';end if;
  local_id:=(p_data->>'id')::uuid;
  if not exists(select 1 from public.orders where id=local_id and sales_channel='EBAY' and external_reference=p_data->>'ref') then
   raise exception 'Exact local eBay reference required';
  end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  saved:=public.command63_financial_save(local_id,(p_data->>'revision')::bigint,p_data->>'basis',(p_data->>'requestId')::uuid,p_data->'document');
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'finance-reconciliation',
   jsonb_build_object('orderId',local_id,'result',saved->>'outcome','revision',saved->'revision','fields',p_data->'fields'));
  return saved-'document';
 when 'review' then
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'review-decision',p_data);
  return 'true';
 else raise exception 'Unsupported action';
 end case;
end $function$;

-- public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb); MD5 e0c55780a01eac3ad5f7fbfe2fd3780e; ACL {postgres=X/postgres,service_role=X/postgres}
CREATE OR REPLACE FUNCTION public.marketplace116b_manual_sync(p_actor uuid, p_action text, p_run uuid DEFAULT NULL::uuid, p_lease uuid DEFAULT NULL::uuid, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare seller text; job marketplace116a.manual_sync_runs%rowtype; target marketplace116a.manual_sync_orders%rowtype;
  o public.orders%rowtype; result jsonb; chosen uuid;
  first_order date; v_outcome jsonb; code text;
begin
 if not exists(select 1 from public.admin_members m where m.user_id=p_actor) then
  raise exception 'Marketplace Admin required' using errcode='42501';
 end if;
 select subject into seller from marketplace116.connection where env='production' and expires_at>now();
 if seller is null then raise exception 'Verified production seller required' using errcode='42501';end if;

 if p_action='list' then
  return (with chosen_rows as materialized(select * from marketplace116a.manual_sync_scope(seller,p_data)),
   page as (select * from chosen_rows order by order_date desc nulls last,id limit 60 offset greatest(0,coalesce((p_data->>'offset')::int,0)))
   select jsonb_build_object('rows',(select coalesce(jsonb_agg(to_jsonb(page) order by order_date desc nulls last,id),'[]') from page),
    'total',count(*),'next',case when count(*)>coalesce((p_data->>'offset')::int,0)+60 then coalesce((p_data->>'offset')::int,0)+60 end)
   from chosen_rows);
 elsif p_action='start' then
  perform pg_advisory_xact_lock(hashtextextended('marketplace116b-manual-sync:'||seller,0));
  select id into chosen from marketplace116a.manual_sync_runs where actor=p_actor and subject=seller
   and finished_at is null and started_at>now()-interval '2 hours' order by started_at desc limit 1;
  if chosen is not null then return jsonb_build_object('run',chosen,'resumed',true);end if;
  insert into marketplace116a.manual_sync_runs(id,actor,subject) values(p_run,p_actor,seller) returning id into chosen;
  insert into marketplace116a.manual_sync_orders(run_id,order_id,reference,external_ref,order_date)
  select chosen,id,reference,external_reference,order_date from marketplace116a.manual_sync_scope(seller,p_data);
  return jsonb_build_object('run',chosen,'resumed',false);
 elsif p_action in ('history','statuses') then
  if p_action='history' then
   return (select coalesce(jsonb_agg(x order by x.finished_at desc),'[]'::jsonb)
    from (select t.finished_at,t.outcome,t.provider from marketplace116a.manual_sync_orders t
     join marketplace116a.manual_sync_runs w on w.id=t.run_id where t.order_id=p_run and w.subject=seller and t.finished_at is not null
     order by t.finished_at desc limit 12)x);
  end if;
  return (select coalesce(jsonb_object_agg(x.order_id,jsonb_build_object('at',x.finished_at,'state',x.outcome->>'state')),'{}'::jsonb)
   from (select distinct on(t.order_id) t.order_id,t.finished_at,t.outcome from marketplace116a.manual_sync_orders t
     join marketplace116a.manual_sync_runs w on w.id=t.run_id where w.subject=seller and
     t.order_id::text in (select value from jsonb_array_elements_text(p_data->'ids')) and t.finished_at is not null
     order by t.order_id,t.finished_at desc)x);
 end if;

 select * into job from marketplace116a.manual_sync_runs
 where id=p_run and actor=p_actor and subject=seller for update;
 if not found then raise exception 'Sync run not available' using errcode='42501';end if;
 if p_action='progress' then
  return (select jsonb_build_object('done',job.finished_at is not null,'orders',count(*),
   'checked',count(*) filter(where finished_at is not null),'matched',count(*) filter(where provider?'ref'),
   'updated',count(*) filter(where outcome->>'state'='updated'),
   'unchanged',count(*) filter(where outcome->>'state'='current'),
   'attention',count(*) filter(where jsonb_array_length(coalesce(outcome->'issues','[]'))>0),
   'unavailable',count(*) filter(where outcome->>'unavailable'='true'),
   'failed',count(*) filter(where outcome->>'failure'='true'),
   'fields',coalesce(sum((outcome->>'fields')::int),0))
   from marketplace116a.manual_sync_orders where run_id=p_run);
 end if;
 if job.finished_at is not null then return null;end if;
 if job.started_at<=now()-interval '2 hours' then raise exception 'Sync attempt expired. Start a fresh sync';end if;
 if p_action='take' then
  if job.lease_until>now() then return jsonb_build_object('stage','busy');end if;
  update marketplace116a.manual_sync_runs set lease=p_lease,lease_until=now()+interval '150 seconds' where id=p_run;
  select coalesce(jsonb_agg(x),'[]') into result from (
   select order_id,reference,external_ref,order_date from marketplace116a.manual_sync_orders where run_id=p_run and provider is null
   order by order_id limit 8)x;
  if jsonb_array_length(result)>0 then return jsonb_build_object('stage','orders','rows',result);end if;

  if job.finance_from is null then
   select min(order_date) into first_order from marketplace116a.manual_sync_orders where run_id=p_run and provider?'ref';
   if first_order is not null then
    job.finance_from:=greatest((first_order::timestamp at time zone 'Europe/London')-interval '1 day',job.started_at-interval '5 years'+interval '1 day');
    job.finance_next:=job.finance_from;
    update marketplace116a.manual_sync_runs set finance_from=job.finance_from,finance_next=job.finance_next where id=p_run;
   end if;
  end if;
  if job.finance_next<job.started_at then
   return jsonb_build_object('stage','finance','from',job.finance_next,'through',least(job.finance_next+interval '28 days',job.started_at));
  end if;
  select coalesce(jsonb_agg(x),'[]') into result from (
   select order_id from marketplace116a.manual_sync_orders where run_id=p_run and finished_at is null order by order_id limit 6)x;
  if jsonb_array_length(result)>0 then return jsonb_build_object('stage','apply','rows',result);end if;
  update marketplace116a.manual_sync_runs set finished_at=now(),lease=null,lease_until=null where id=p_run;
  return jsonb_build_object('stage','done');
 end if;
 if p_lease is null or job.lease is distinct from p_lease or job.lease_until<=now() then
  raise exception 'Sync lease expired' using errcode='40001';
 end if;
 if p_action='release' then
  update marketplace116a.manual_sync_runs set lease=null,lease_until=null where id=p_run;
  return 'true';
 elsif p_action='observe' then
  update marketplace116a.manual_sync_orders t set provider=p_data->'provider',
   buyer_keys=array(select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]')) where value~'^[a-f0-9]{64}$')
   where t.run_id=p_run and t.order_id=(p_data->>'id')::uuid and t.provider is null;
  return to_jsonb(found);
 elsif p_action='refs' then
  return (select coalesce(jsonb_agg(distinct provider->>'ref'),'[]') from marketplace116a.manual_sync_orders where run_id=p_run and provider?'ref');
 elsif p_action='finance-evidence' then
  insert into marketplace116a.manual_sync_evidence(run_id,tx_id,provider_ref,evidence)
  select p_run,x->>'id',x->>'ref',x from jsonb_array_elements(p_data->'rows') x
   where x->>'id' is not null and exists(select 1 from marketplace116a.manual_sync_orders y where y.run_id=p_run and y.provider->>'ref'=x->>'ref')
  on conflict(run_id,tx_id) do nothing;
  return 'true';
 elsif p_action='advance' then
  update marketplace116a.manual_sync_runs set finance_next=least(finance_next+interval '28 days',started_at),
   finance_gaps=case when p_data->>'failed'='true' then array_append(finance_gaps,least(finance_next+interval '28 days',started_at)) else finance_gaps end where id=p_run;
  return 'true';
 end if;

 select * into target from marketplace116a.manual_sync_orders where run_id=p_run and order_id=(p_data->>'id')::uuid for update;
 if not found or target.provider is null or target.finished_at is not null then return null;end if;
 select * into o from public.orders where id=target.order_id and sales_channel='EBAY' for share;
 if p_action='material' then
  if o.id is null or o.external_reference is distinct from target.external_ref then return null;end if;
  return jsonb_build_object('provider',target.provider,'requestId',target.request_id,'prepared',target.prepared,
   'local',jsonb_build_object('orderId',o.id,'currency',o.currency,'items',o.items,'orderDate',o.order_date,
   'total',o.total_pence,'subtotal',o.subtotal_pence,'postage',o.delivery_pence,'refund',o.refunded_pence,'payment',o.payment_status,'status',o.status),
   'complete',job.finance_next>=job.started_at and job.finance_from<=(o.order_date::timestamp at time zone 'Europe/London') and not exists(select 1 from unnest(job.finance_gaps) gap where gap>=o.order_date::timestamp at time zone 'Europe/London'),
   'evidence',(select coalesce(jsonb_agg(evidence order by tx_id),'[]') from marketplace116a.manual_sync_evidence
                where run_id=p_run and provider_ref=target.provider->>'ref'));
 elsif p_action='prepare' then
  if target.prepared is not null then return target.prepared;end if;
  update marketplace116a.manual_sync_orders set prepared=p_data->'prepared' where run_id=p_run and order_id=target.order_id;
  return p_data->'prepared';
 elsif p_action='finish' then
  v_outcome:=p_data->'outcome';
  if o.id is null or o.external_reference is distinct from target.external_ref then
   v_outcome:=jsonb_build_object('state','attention','issues',jsonb_build_array('The local order reference changed during synchronisation. Check the reference and retry.'),'fields',0);
  end if;
  if o.id is not null and o.external_reference is not distinct from target.external_ref and target.provider?'ref' and
    cardinality(target.buyer_keys)>0 then
   lock table marketplace116a.privacy_events in share row exclusive mode;
   if not exists(select 1 from marketplace116a.privacy_events e
    where e.identity_keys && target.buyer_keys or o.id=any(e.matched_orders)) then
   insert into marketplace116a.buyer_links(order_id,identity_key)
    select o.id,value from unnest(target.buyer_keys) value on conflict do nothing;
   end if;
  end if;
  update marketplace116a.manual_sync_orders set outcome=v_outcome,finished_at=now(),buyer_keys=null,prepared=null
   where run_id=p_run and order_id=target.order_id;
  if target.provider?'ref' then
   perform public.marketplace116a_admin(p_actor,'production','issueResolve',jsonb_build_object('key','local:'||target.order_id));
  end if;
  code:='manual-sync:'||target.order_id;
  if jsonb_array_length(coalesce(v_outcome->'issues','[]'))>0 then
   perform public.marketplace116a_admin(p_actor,'production','issueUpsert',jsonb_build_object('rows',jsonb_build_array(
    jsonb_build_object('key',code,'ref',coalesce(target.external_ref,target.reference),'kind','local-order','detail',v_outcome->'issues'->>0))));
  else
   perform public.marketplace116a_admin(p_actor,'production','issueResolve',jsonb_build_object('key',code));
  end if;
  return v_outcome;
 end if;
 raise exception 'Unsupported manual sync operation';
end $function$;

-- public.marketplace116a_admin(uuid,text,text,jsonb); MD5 2b130aea27b752eba9762f400e566976; ACL {postgres=X/postgres,service_role=X/postgres}
CREATE OR REPLACE FUNCTION public.marketplace116a_admin(p_actor uuid, p_env text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare seller marketplace116.connection%rowtype; r jsonb; old_row marketplace116.mapping%rowtype; saved marketplace116.mapping%rowtype;
 op text; subject_key text; listing_key text; offered_sku text; variant text; target_key text; target_kind text; query_text text;
 starts date; ends date; page integer; rows_count integer; selected text; pref marketplace116.automation%rowtype; issue jsonb;
begin
 if p_env not in ('production','sandbox') or not exists(select 1 from public.admin_members where user_id=p_actor)
  or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then
  raise exception 'Admin access required' using errcode='42501';end if;
 select * into seller from marketplace116.connection where env=p_env;
 subject_key:=coalesce(seller.subject,'unconnected');
 case p_action
 when 'overview' then
  return jsonb_build_object(
   'automation',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('canEnable',
     p_env='production' and seller.expires_at>now() and c.operation is not null and a.operation in ('Order retrieval','Financial retrieval'))
     order by a.operation) from marketplace116.automation a left join marketplace116a.capabilities c using(operation)),
   'issues',(select coalesce(jsonb_agg(to_jsonb(x)-'subject'-'env'),'[]') from(
    select * from marketplace116a.issues where env=p_env and subject=subject_key and closed_at is null order by seen_at desc limit 100)x),
   'privacyPending',(select count(*) from marketplace116a.privacy_events where p_env='production' and outcome is null),
   'issueCount',(select count(*) from marketplace116a.issues where env=p_env and subject=subject_key and closed_at is null),
   'mappingNames',(select jsonb_object_agg(t.id,to_jsonb(t)) from(
    select c.id,c.name,c.sku,c.category from public.components c where c.id in(select target from marketplace116.catalogue
      union select target from marketplace116.mapping where env=p_env and subject=subject_key and kind='component')
    union all select a.id,a.name,a.sku,a.kind from public.assemblies a where a.id in
      (select target from marketplace116.mapping where env=p_env and subject=subject_key and kind='assembly')) t));
 when 'settings' then
  if p_env<>'production' then raise exception 'Production settings are read-only in the sandbox view' using errcode='42501';end if;
  op:=p_data->>'operation';
  if jsonb_typeof(p_data->'enabled') is distinct from 'boolean'
    or (p_data->>'minutes')::int not in (5,10,15,30,60) then raise exception 'Choose a supported interval';end if;
  if (p_data->>'enabled')::boolean and (p_env<>'production' or seller.expires_at is null or seller.expires_at<=now()
     or op not in ('Order retrieval','Financial retrieval')
     or not exists(select 1 from marketplace116a.capabilities c where c.operation=op)) then
     raise exception 'Verified provider capability and separate activation are required' using errcode='42501';
  end if;
  update marketplace116.automation a set enabled=(p_data->>'enabled')::boolean,minutes=(p_data->>'minutes')::int,
    revision=a.revision+1,next_due=case when (p_data->>'enabled')::boolean then now()+make_interval(mins=>(p_data->>'minutes')::int) end
  where a.operation=op and a.revision=(p_data->>'revision')::int returning * into pref;
  if not found then raise exception 'Setting changed. Refresh before saving.' using errcode='40001';end if;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'automation-setting',
     jsonb_build_object('operation',op,'interval',pref.minutes,'enabled',pref.enabled,'revision',pref.revision));
  return to_jsonb(pref);
 when 'products' then
  query_text:=lower(left(btrim(coalesce(p_data->>'q','')),80));
  target_kind:=coalesce(p_data->>'kind','component');
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.id),'[]') from(
   select * from (
    select c.id,c.name,c.sku,c.category,c.individually as eligible from public.components c
     where target_kind='component' and c.active
    union all select a.id,a.name,a.sku,a.kind,true from public.assemblies a
     where target_kind='assembly' and a.active and a.kind<>'wiring-kit'
   ) y where query_text='' or strpos(lower(concat_ws(' ',y.name,y.sku,y.category)),query_text)>0
   order by y.name,y.id limit 30) x);
 when 'mapping' then
  listing_key:=coalesce(p_data->>'listing','');offered_sku:=lower(btrim(coalesce(p_data->>'sku','')));
  target_key:=p_data->>'target';target_kind:=p_data->>'kind';variant:=nullif(btrim(coalesce(p_data->>'variationId','')),'');
  if seller.subject is null or listing_key !~ '^[0-9]{6,20}$' or length(offered_sku)>100
   or jsonb_typeof(p_data->'active') is distinct from 'boolean' then raise exception 'A verified seller and listing are required';end if;
  if variant is not null and not exists(select 1 from marketplace116a.variations v where v.env=p_env
    and v.subject=subject_key and v.listing=listing_key and v.variation_id=variant and lower(v.sku)=offered_sku) then
    raise exception 'Retrieve genuine provider evidence for this variation first';end if;
  if exists(select 1 from marketplace116.catalogue c where c.listing=listing_key and (c.units>1 or c.issue is not null or c.target='AI-Pot-SS-AlphaMini-A500K')
    and (offered_sku='' or lower(c.sku)=offered_sku)) then raise exception 'This offer requires its existing controlled allocation route';end if;
  if not ((target_kind='component' and exists(select 1 from public.components where id=target_key and active and individually))
    or (target_kind='assembly' and exists(select 1 from public.assemblies where id=target_key and active and kind<>'wiring-kit'))) then
   raise exception 'Choose an eligible active product';end if;
  perform pg_advisory_xact_lock(hashtextextended('marketplace116a-map:'||p_env||':'||subject_key||':'||listing_key||':'||offered_sku,0));
  select * into old_row from marketplace116.mapping where env=p_env and subject=subject_key and listing=listing_key and sku=offered_sku;
  if coalesce(old_row.revision,0)<>(p_data->>'revision')::int then raise exception 'Mapping changed; reload before saving' using errcode='40001';end if;
  if old_row.revision is not null and old_row.variation_id is not null and variant is distinct from old_row.variation_id then
   raise exception 'Retain the verified variation identity. A different offer requires a separate mapping.';
  end if;
  if exists(select 1 from marketplace116.catalogue c where c.listing=listing_key and (offered_sku='' or lower(c.sku)=offered_sku or lower(c.alias)=offered_sku)
    and c.target<>target_key) then raise exception 'Historical catalogue mapping requires explicit evidence review';end if;
  insert into marketplace116.mapping(env,subject,listing,sku,kind,target,active,variation_id)
    values(p_env,subject_key,listing_key,offered_sku,target_kind,target_key,(p_data->>'active')::boolean,variant)
  on conflict(env,subject,listing,sku) do update set kind=excluded.kind,target=excluded.target,active=excluded.active,
     revision=marketplace116.mapping.revision+1,variation_id=excluded.variation_id returning * into saved;
  insert into marketplace116a.mapping_history(env,actor,prior,corrected)
   values(p_env,p_actor,case when old_row.revision is not null then to_jsonb(old_row)-'subject' end,to_jsonb(saved)-'subject');
  return to_jsonb(saved)-'subject';
 when 'variations' then
  if seller.subject is null or jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>300 then
   raise exception 'Genuine seller and bounded variation evidence required';end if;
  insert into marketplace116a.variations(env,subject,listing,variation_id,sku)
  select distinct on (x->>'listing',x->>'variationId') p_env,subject_key,x->>'listing',x->>'variationId',left(x->>'sku',100)
   from jsonb_array_elements(p_data->'rows') x
   where x->>'listing'~'^[0-9]{6,20}$' and x->>'variationId'~'^[A-Za-z0-9!_-]{1,100}$' and x->>'sku' is not null
   order by x->>'listing',x->>'variationId',x->>'sku'
   on conflict(env,subject,listing,variation_id) do update set seen_at=now()
    where marketplace116a.variations.sku=excluded.sku;
  return 'true';
 when 'locals' then
  if p_env<>'production' then return '{"rows":[],"total":0,"next":null}';end if;
  query_text:=lower(btrim(left(coalesce(p_data->>'q',''),100)));
  starts:=nullif(p_data->>'from','')::date;ends:=nullif(p_data->>'through','')::date;
  page:=greatest(0,least(9999,coalesce((p_data->>'offset')::int,0)));
  selected:=coalesce(p_data->>'status','all');
  with scoped as materialized (
   select o.id,o.reference,o.external_reference,o.order_date,o.payment_status,o.status,o.total_pence,o.subtotal_pence,o.delivery_pence,o.refunded_pence,
    case when nullif(o.external_reference,'') is null then 'missing'
      when exists(select 1 from marketplace116a.issues e where e.env=p_env and e.subject=subject_key and e.ref=o.external_reference and e.closed_at is null)
        then 'attention'
      when exists(select 1 from marketplace116.financial_evidence e where e.env=p_env and e.subject=subject_key and e.source->>'ref'=o.external_reference)
        then 'evidence'
      else 'unchecked' end reconciliation
   from public.orders o where o.sales_channel='EBAY'
    and (p_data->'ids' is null or o.id::text in (select value from jsonb_array_elements_text(p_data->'ids')))
    and (query_text='' or strpos(lower(concat_ws(' ',o.reference,o.external_reference)),query_text)>0)
    and (starts is null or o.order_date>=starts) and (ends is null or o.order_date<=ends)
  ), chosen as materialized (select * from scoped where selected='all' or reconciliation=selected),
  counted as(select count(*) as total from chosen), slice as(select * from chosen order by order_date desc nulls last,id limit 60 offset page)
  select jsonb_build_object('total',counted.total,'next',case when counted.total>page+60 then page+60 end,
    'rows',(select coalesce(jsonb_agg(to_jsonb(slice) order by order_date desc nulls last,id),'[]') from slice))
   into r from counted;
  return r;
 when 'import' then
  if p_env<>'production' or seller.subject is null or seller.expires_at<=now()
   or seller.subject is distinct from p_data->>'subject' then
    raise exception 'Verified production seller required' using errcode='42501';end if;
  return marketplace116a.import_reviewed(p_actor,p_env,p_data);
 when 'issueUpsert' then
  if jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>300 then raise exception 'Invalid review batch';end if;
  insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
   select distinct on(x->>'key') p_env,subject_key,left(x->>'key',180),left(x->>'ref',100),left(x->>'kind',40),left(x->>'detail',240)
   from jsonb_array_elements(p_data->'rows') x where length(x->>'key') between 1 and 180 order by x->>'key'
   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    closed_at=case when marketplace116a.issues.resolution='Resolved by provider recheck' then null else marketplace116a.issues.closed_at end;
  return 'true';
 when 'issueResolve' then
  update marketplace116a.issues set closed_at=now(),closed_by=p_actor,resolution='Resolved by provider recheck'
   where env=p_env and subject=subject_key and (issue_key=p_data->>'key' or issue_key in
     (select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]'::jsonb)))) and closed_at is null;
  return to_jsonb(found);
 when 'dismiss' then
  update marketplace116a.issues set closed_at=now(),closed_by=p_actor,resolution=ironclad69.clean(p_data->>'reason',5,240)
   where env=p_env and subject=subject_key and issue_key=p_data->>'key' and closed_at is null;
  return to_jsonb(found);
 else raise exception 'Unsupported operator action';
 end case;
end $function$;
