CREATE OR REPLACE FUNCTION public.command63_financial_save(p_order_id uuid, p_expected_revision bigint, p_order_basis_hash text, p_request_id uuid, p_document jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET lock_timeout TO '1s'
 SET statement_timeout TO '5s'
AS $function$
declare actor uuid:=public.command63_finance_actor();o public.orders%rowtype;f public.order_financial_records%rowtype;r public.order_financial_requests%rowtype;digest text;basis text;v_result jsonb;prior jsonb;inserted integer;next_revision bigint;
begin
 if p_request_id is null or p_order_id is null or p_expected_revision is null or p_expected_revision not between 0 and 999999999 or p_order_basis_hash is null or p_order_basis_hash!~'^[a-f0-9]{64}$' or p_document is null or octet_length(convert_to(p_document::text,'UTF8'))>32768 then raise exception 'Invalid financial mutation identity or bounds' using errcode='22023';end if;
 digest:=encode(sha256(convert_to(jsonb_build_object('order',p_order_id,'expectedRevision',p_expected_revision,'orderBasis',p_order_basis_hash,'document',p_document)::text,'UTF8')),'hex');
 insert into public.order_financial_requests(actor_id,request_id,order_id,payload_hash) values(actor,p_request_id,p_order_id,digest) on conflict(actor_id,request_id) do nothing;get diagnostics inserted=row_count;
 if inserted=0 then
  select * into r from public.order_financial_requests where actor_id=actor and request_id=p_request_id for update;
  if r.payload_hash is distinct from digest or r.order_id is distinct from p_order_id then raise exception 'Financial request identity was reused with different inputs' using errcode='22023';end if;
  if r.result is null then raise exception 'Financial request outcome is unresolved' using errcode='40001';end if;
  return r.result||jsonb_build_object('idempotent',true);
 end if;
 select * into o from public.orders where id=p_order_id for share;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';end if;
 perform eclipse_finance.check_recorded_costs(p_order_id,p_document);perform public.command63_finance_validate(p_document,o.items,o.currency);basis:=public.command63_finance_basis(o);
 select * into f from public.order_financial_records where order_id=p_order_id for update;
 if basis<>p_order_basis_hash then v_result:=jsonb_build_object('version',1,'outcome','order-conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.revision<>p_expected_revision or f.order_id is null and p_expected_revision<>0 then v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.document=p_document and f.order_basis_hash=basis then v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',true,'orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',f.document);
 else
  if f.order_id is null then
   insert into public.order_financial_records(order_id,revision,document,order_basis_hash,updated_by) values(p_order_id,1,p_document,basis,actor) on conflict(order_id) do nothing returning * into f;get diagnostics inserted=row_count;
   if inserted=0 then select * into f from public.order_financial_records where order_id=p_order_id for update;v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis);else next_revision:=1;prior:=null;end if;
  else
   prior:=f.document;next_revision:=f.revision+1;
   update public.order_financial_records set revision=next_revision,document=p_document,order_basis_hash=basis,updated_at=clock_timestamp(),updated_by=actor where order_id=p_order_id and revision=p_expected_revision returning * into f;
   if not found then raise exception 'Financial revision changed' using errcode='40001';end if;
  end if;
  if v_result is null then
   insert into public.order_financial_revisions(order_id,revision,actor_id,request_id,before_document,after_document,order_basis_hash) values(p_order_id,next_revision,actor,p_request_id,prior,p_document,basis);
   v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',false,'orderId',p_order_id,'requestId',p_request_id,'revision',next_revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',p_document);
  end if;
 end if;
 update public.order_financial_requests set result=v_result||jsonb_build_object('idempotent',false) where actor_id=actor and request_id=p_request_id;
 return v_result||jsonb_build_object('idempotent',false);
end;$function$

