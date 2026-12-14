CREATE OR REPLACE FUNCTION public.command63_financial_read(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET lock_timeout TO '1s'
 SET statement_timeout TO '5s'
AS $function$
declare actor uuid:=public.command63_finance_actor();o public.orders%rowtype;f public.order_financial_records%rowtype;basis text;history jsonb;
begin
 select * into o from public.orders where id=p_order_id;if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';end if;basis:=public.command63_finance_basis(o);
 select * into f from public.order_financial_records where order_id=p_order_id;
 select coalesce(jsonb_agg(x order by x.revision desc),'[]'::jsonb) into history from(select revision,actor_id,recorded_at from public.order_financial_revisions where order_id=p_order_id order by revision desc limit 10)x;
 return jsonb_build_object('version',1,'orderId',p_order_id,'orderBasisHash',basis,'revision',coalesce(f.revision,0),'document',f.document,'savedOrderBasisHash',f.order_basis_hash,'orderBasisMatches',f.order_basis_hash is null or f.order_basis_hash=basis,'updatedAt',f.updated_at,'updatedBy',f.updated_by,'history',history);
end;$function$

