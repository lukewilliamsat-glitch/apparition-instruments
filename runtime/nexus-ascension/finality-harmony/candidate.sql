CREATE OR REPLACE FUNCTION public.marketplace116b_commit_commercial(p_id uuid, p_stock text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
AS $function$
declare v_actor uuid:=auth.uid(); t marketplace116a.commercial_tickets%rowtype; o public.orders%rowtype;
 result jsonb; proof jsonb; doc jsonb; costs jsonb; lines jsonb; keyset text[]; save_result jsonb;
begin
 if v_actor is null or not exists(select 1 from public.admin_members where user_id=v_actor) then
  raise exception 'Admin required' using errcode='42501';end if;
 select * into t from marketplace116a.commercial_tickets where id=p_id and commercial_tickets.actor=v_actor for update;
 if not found or not exists(select 1 from marketplace116.connection where env='production' and subject=t.subject and expires_at>now()) then
  raise exception 'Verified seller and original review required' using errcode='42501';end if;
 if t.receipt is not null then
  if t.stock_decision is distinct from p_stock then raise exception 'The original import stock decision already applied' using errcode='22023';end if;
  return t.receipt;
 end if;
 if t.created_at<now()-interval '15 minutes' or coalesce(p_stock,'') not in ('accounted','deduct') then
  raise exception 'Refresh the review and confirm the stock treatment' using errcode='22023';end if;
 proof:=t.proof;
 if jsonb_typeof(proof) is distinct from 'object'
 or proof#>>'{order,channel}' is distinct from 'EBAY'
 or proof#>>'{order,externalReference}' is distinct from t.provider_ref
 or coalesce(proof->>'mode','') not in ('new','historical')
 or (proof->>'mode'='new' and p_stock<>'deduct')
 or jsonb_typeof(proof->'document') is distinct from 'object'
 or jsonb_typeof(proof#>'{document,lines}') is distinct from 'array'
 or jsonb_typeof(proof#>'{order,items}') is distinct from 'array'
 or jsonb_typeof(proof->'keys') is distinct from 'array'
 or jsonb_typeof(proof->'lines') is distinct from 'array'
 or proof#>'{document,feesComplete}' is distinct from 'false'::jsonb
 then raise exception 'Refresh import review: proof identity or financial completeness invalid' using errcode='22023';end if;
 if jsonb_array_length(proof#>'{document,lines}')<>jsonb_array_length(proof#>'{order,items}')
 or proof#>>'{document,currency}' is distinct from 'GBP'
 or proof#>>'{document,actualPaidMinor}' is distinct from proof->>'total'
 or proof#>>'{document,postageMinor}' is distinct from proof#>>'{order,postagePence}'
 or exists(select from jsonb_array_elements(proof#>'{document,lines}') with ordinality d(v,pos)
 join jsonb_array_elements(proof#>'{order,items}') with ordinality i(v,pos) using(pos)
 where d.v->>'productId' is distinct from i.v->>'productId'
 or d.v->>'quantity' is distinct from i.v->>'quantity'
 or d.v->>'unitPriceMinor' is distinct from i.v->>'unitPricePence')
 then raise exception 'Refresh import review: financial lines do not match reviewed order' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('marketplace116b:external-identity',0));
 perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(t.provider_ref),0));
 if coalesce(proof->>'legacy','')<>'' and lower(proof->>'legacy')<>lower(t.provider_ref) then
  perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(proof->>'legacy'),0));
 end if;
 select o2.* into o from public.orders o2
 where o2.sales_channel='EBAY' and (o2.external_reference_key in (lower(t.provider_ref),lower(proof->>'legacy')) or exists(
  select 1 from marketplace116.link l where l.env='production' and l.subject=t.subject and l.ref=t.provider_ref and l.order_id=o2.id
 )) limit 1;
 if found then
  result:=jsonb_build_object('id',o.id,'reference',o.reference,'duplicate',true);
 else
  keyset:=array(select value from jsonb_array_elements_text(proof->'keys') where value~'^[a-f0-9]{64}$');
  lock table marketplace116a.privacy_events in share row exclusive mode;
  if exists(select 1 from marketplace116a.privacy_events e where e.identity_keys && keyset) then
   raise exception 'Review the account privacy case before importing this order' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(proof->'lines') x where x#>>'{mapping,allocation}'='marketplace-only') then
   if exists(select 1 from jsonb_array_elements(proof->'lines') x where x#>>'{mapping,allocation}'='marketplace-only' and
       (x->>'listing'<>'128091459184' or upper(x->>'sku')<>'AI-POT-ALPHA-A500K-MINI-S01' or x#>>'{mapping,id}'<>'AI-Pot-SS-AlphaMini-A500K')) then
    raise exception 'Verified Alpha mini listing required' using errcode='22023';end if;
   insert into marketplace116a.alpha_context(transaction_id,actor,external_ref,request_id)
    values(pg_current_xact_id(),v_actor,t.provider_ref,(proof#>>'{order,requestId}')::uuid);
  end if;
  result:=marketplace116a.create_commercial_order(proof->'order',proof,p_stock);
  select * into o from public.orders where id=(result->>'id')::uuid;
  if result->>'duplicate'='false' then
   insert into marketplace116.link values('production',t.subject,t.provider_ref,o.id,proof->'lines');
   insert into marketplace116a.buyer_links(order_id,identity_key)
    select o.id,k from unnest(keyset) k on conflict do nothing;
   doc:=proof->'document';
   costs:=case when proof->>'mode'='new' then ironclad69.average_order_lines(o.items,pg_current_xact_id(),false)
        else ironclad69.average_order_lines(o.items,null,true) end;
   select jsonb_agg(l.value||jsonb_build_object('label',i.value->>'name')||
    case when c.value is null then '{}'::jsonb else jsonb_build_object('unitCostMicro',(c.value->>'unit_micro')::numeric,
     'costState',case when proof->>'mode'='new' then 'confirmed' else 'estimated' end,
     'costSource',case when proof->>'mode'='new' then 'IRONCLAD recorded order acquisition snapshot'
     else 'IRONCLAD current weighted average estimate, not sale-time evidence' end) end order by l.ordinality)
    into lines from jsonb_array_elements(doc->'lines') with ordinality l
      join jsonb_array_elements(o.items) with ordinality i on i.ordinality=l.ordinality
      left join lateral (select value from jsonb_array_elements(costs) where (value->>'line_index')::int=l.ordinality-1
       and value->>'component_id'=i.value->>'productId' limit 1)c on true;
   doc:=jsonb_set(doc,'{lines}',lines);
   save_result:=public.command63_financial_save(o.id,0,public.command63_finance_basis(o),p_id,doc);
   if save_result->>'outcome' is distinct from 'committed' then
    raise exception 'Import financial document not committed; review and retry' using errcode='PT409';end if;
   insert into marketplace116.activity(actor,env,action,data) values(v_actor,'production','manual-commercial-order-import',
    jsonb_build_object('orderId',o.id,'source',t.provider_ref,'mode',proof->>'mode','stock',p_stock));
  end if;
  delete from marketplace116a.alpha_context where transaction_id=pg_current_xact_id();
 end if;
 update marketplace116a.commercial_tickets set proof=null,receipt=result,stock_decision=p_stock where id=p_id;
 return result;
end $function$;
