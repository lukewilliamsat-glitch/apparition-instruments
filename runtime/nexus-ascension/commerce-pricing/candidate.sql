create function coronation122b.nexus_validate_saved_quote(p_order uuid,p_quote text) returns void
language plpgsql stable set search_path='' as $$
declare o public.orders%rowtype;q coronation122b.checkout_quotes%rowtype;line jsonb;total bigint:=0;
begin
 select * into strict o from public.orders where id=p_order;
 select * into strict q from coronation122b.checkout_quotes where order_id=p_order;
 if q.quote_id is distinct from p_quote or o.currency is distinct from 'GBP' or o.sales_channel is distinct from 'WEBSITE'
 or o.subtotal_pence is null or o.delivery_pence is null or o.total_pence is null
 or o.subtotal_pence<0 or o.delivery_pence<0 or o.total_pence<>o.subtotal_pence+o.delivery_pence
 or q.original_minor is null or q.discount_minor is null or q.discount_minor<0
 or q.original_minor-q.discount_minor<>o.subtotal_pence
 or jsonb_typeof(o.items) is distinct from 'array' or jsonb_array_length(o.items) not between 1 and 10
 then raise exception 'Saved checkout quote does not reconcile' using errcode='PT409';end if;
 for line in select value from jsonb_array_elements(o.items) loop
  if line->>'currency' is distinct from 'GBP'
   or coalesce(line->>'quantity','')!~'^[1-9][0-9]?$'
   or coalesce(line->>'unitPrice','')!~'^[1-9][0-9]{0,8}$'
   or coalesce(line->>'lineTotal','')!~'^[1-9][0-9]{0,9}$'
   then raise exception 'Saved checkout line is invalid' using errcode='PT409';end if;
  if (line->>'quantity')::bigint*(line->>'unitPrice')::bigint<>(line->>'lineTotal')::bigint
   then raise exception 'Saved checkout line total differs' using errcode='PT409';end if;
  total:=total+(line->>'lineTotal')::bigint;
 end loop;
 if total<>o.subtotal_pence then raise exception 'Saved checkout subtotal differs' using errcode='PT409';end if;
end $$;
revoke all on function coronation122b.nexus_validate_saved_quote(uuid,text) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.coronation122b_checkout(p_request jsonb, p_owner text, p_expiration bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare oid uuid; req uuid; owner uuid; request_hash_value text; quote jsonb; shipping bigint; code_id uuid;
 row public.orders%rowtype; quoted text; subtotal bigint; plan jsonb;
begin
 perform public.assert_store_accepting_orders();
 if coalesce(p_request->>'requestId','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  or coalesce(p_request->>'quoteId','') !~ '^[0-9a-f]{64}$'
  or coalesce(p_request->>'deliveryMethod','') !~ '^[a-z][a-z0-9-]{1,20}$'
 then raise exception 'Invalid checkout request';end if;
 req:=(p_request->>'requestId')::uuid;
 owner:=(p_request->>'ownerUserId')::uuid;
 if p_owner is distinct from coalesce('account:'||owner::text,'guest:checkout') then raise exception 'Invalid checkout owner';end if;
 request_hash_value:=md5((p_request-'requestId')::text);
 perform pg_advisory_xact_lock(122067);
 select * into row from public.orders where request_id=req;
 if found then
  if row.request_hash is distinct from request_hash_value or row.owner_user_id is distinct from owner
   or row.payment_status<>'unpaid' or not exists(select from coronation122b.checkout_quotes where order_id=row.id)
  then raise exception 'Checkout request differs from the saved order';end if;
 else
  quote:=coronation122b.quote(p_request->'items',p_request->>'code');
  quoted:=coronation122b.fingerprint(quote);
  if quoted<>p_request->>'quoteId' then raise exception 'Basket quote changed';end if;
  select (v->>'price')::bigint into shipping from jsonb_array_elements(quote->'delivery') v where v->>'id'=p_request->>'deliveryMethod';
  if shipping is null or shipping<0 or shipping is distinct from (p_request->>'expectedDeliveryPence')::bigint then raise exception 'Delivery quote changed';end if;
  subtotal:=(quote->>'subtotalMinor')::bigint;
  insert into public.orders(request_id,request_hash,subtotal_pence,delivery_pence,total_pence,customer,delivery,items,owner_user_id)
   values(req,request_hash_value,subtotal,shipping,subtotal+shipping,'{}',jsonb_build_object('country','GB'),quote->'items',owner)
   returning * into row;
  oid:=row.id;
  insert into coronation122b.checkout_quotes values(oid,quoted,(quote->>'originalMinor')::bigint,
    (quote->>'discountMinor')::bigint,quote->'offers');
  code_id:=(quote->>'codeRuleId')::uuid;
  perform coronation122b.claim_code(oid,code_id,(select (v->>'revision')::int from jsonb_array_elements(quote->'offers') v where v->>'id'=code_id::text));
 end if;
 -- A retry uses frozen sale evidence, never current catalogue prices.
 perform coronation122b.nexus_validate_saved_quote(row.id,p_request->>'quoteId');
 plan:=public.convergence92_prepare(row.id,p_owner,p_expiration);
 if not exists(select 1 from dominion79.holds where order_id=row.id and state='held') then raise exception 'Checkout reservation is closed';end if;
 return jsonb_build_object('id',row.id,'reference',row.reference,'totalPence',row.total_pence,'plan',plan);
end $function$;
