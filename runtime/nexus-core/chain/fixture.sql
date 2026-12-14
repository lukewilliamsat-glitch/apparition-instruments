alter table quartermaster79.packing add request_id uuid,add sku text,add measured_mm int[],add measured_grams int,add postal_class text,add tracking text,add estimated_postage_minor bigint,add packed_at timestamptz;
create table quartermaster79.material(sku text primary key,quantity bigint,tare_grams int,outer_mm int[]);
create table quartermaster79.purchase(id uuid primary key,sku text,supplier uuid,reference text,quantity int,remaining int,total_minor bigint);
create table quartermaster79.movement(sku text,quantity_delta int,resulting bigint,kind text,purchase_id uuid,order_id uuid);
CREATE OR REPLACE FUNCTION quartermaster79.receive(p_id uuid, p_sku text, p_supplier uuid, p_ref text, p_qty integer, p_total bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare prior quartermaster79.purchase%rowtype; n bigint;
begin
 perform 1 from quartermaster79.material where sku=p_sku for update;
 if not found then raise exception 'Unknown packaging SKU';end if;
 select * into prior from quartermaster79.purchase where id=p_id;
 if found then
  if (prior.sku,prior.supplier,prior.reference,prior.quantity,prior.total_minor) is distinct from (p_sku,p_supplier,p_ref,p_qty,p_total) then
   raise exception 'Purchase idempotency conflict' using errcode='23505';
  end if;
  return false;
 end if;
 insert into quartermaster79.purchase(id,sku,supplier,reference,quantity,remaining,total_minor)
 values(p_id,p_sku,p_supplier,p_ref,p_qty,p_qty,p_total);
 update quartermaster79.material set quantity=quantity+p_qty where sku=p_sku returning quantity into n;
 insert into quartermaster79.movement(sku,quantity_delta,resulting,kind,purchase_id) values(p_sku,p_qty,n,'purchase',p_id);
 return true;
end $function$
;
CREATE OR REPLACE FUNCTION quartermaster79.complete(p_order uuid, p_request uuid, p_purchase uuid, p_mm integer[], p_grams integer, p_service text, p_tracking text, p_estimate bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k quartermaster79.packing%rowtype; m quartermaster79.material%rowtype; b quartermaster79.purchase%rowtype;
 n bigint; cost bigint; used integer; cap_mm integer[]; cap_grams integer; parcel integer[];
begin
 perform 1 from public.orders where id=p_order and payment_status in ('paid','partially_refunded') and fulfillment_applied_at is not null
    and status in ('pending','in_production','ready_to_dispatch') for share;
 if not found then raise exception 'Use an eligible paid unshipped order';end if;
 select * into strict k from quartermaster79.packing where order_id=p_order for update;
 if k.request_id<>p_request then raise exception 'Packing request mismatch';end if;
 if k.state='packed' then
  if (k.purchase_id,k.measured_mm,k.measured_grams,k.postal_class,k.tracking,k.estimated_postage_minor)
   is distinct from (p_purchase,p_mm,p_grams,p_service,p_tracking,p_estimate) then raise exception 'Conflicting packing replay';end if;
  return k.state;
 end if;
 if k.state<>'reserved' or array_ndims(p_mm) is distinct from 1 or array_length(p_mm,1) is distinct from 3
   or exists(select 1 from unnest(p_mm) d where d is null or d not between 1 and 1500) or p_grams is null or p_grams not between 1 and 25000
   or coalesce(p_service,'') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$'
   or (p_tracking is not null and p_tracking !~ '^[A-Za-z0-9][A-Za-z0-9 -]{3,47}$') then raise exception 'Invalid measured parcel';end if;
 select * into strict m from quartermaster79.material where sku=k.sku for update;
 select * into strict b from quartermaster79.purchase where id=p_purchase and sku=k.sku and remaining>0 for update;
 if m.quantity<1 then raise exception 'No physical packaging to consume';end if;
 if p_grams<m.tare_grams or exists(select 1 from generate_subscripts(p_mm,1) i where p_mm[i]<m.outer_mm[i]) then
  raise exception 'Measured parcel cannot be smaller than its material';end if;
 -- Initial eligible formats are the existing UK fixture only; estimates remain separate from purchased postage.
 case p_service
  when 'letter' then cap_mm:=array[240,165,5];cap_grams:=100;
  when 'large-letter' then cap_mm:=array[353,250,25];cap_grams:=750;
  when 'small-parcel' then cap_mm:=array[450,350,160];cap_grams:=2000;
  else raise exception 'Unreviewed postal class';
 end case;
 parcel:=array(select d from unnest(p_mm) d order by d desc);
 if p_grams>cap_grams or exists(select 1 from generate_subscripts(parcel,1) i where parcel[i]>cap_mm[i])
  then raise exception 'Measured parcel exceeds postal class';end if;
 used:=b.quantity-b.remaining;
 -- Explicit evidence of the actual packaging batch and deterministic minor-unit allocation over that batch.
 cost:=(b.total_minor*(used+1))/b.quantity-(b.total_minor*used)/b.quantity;
 update quartermaster79.purchase set remaining=remaining-1 where id=b.id;
 update quartermaster79.material set quantity=quantity-1 where sku=k.sku returning quantity into n;
 insert into quartermaster79.movement(sku,quantity_delta,resulting,kind,purchase_id,order_id) values(k.sku,-1,n,'packed',b.id,p_order);
 update quartermaster79.packing set purchase_id=b.id,measured_mm=p_mm,measured_grams=p_grams,postal_class=p_service,tracking=p_tracking,
  estimated_postage_minor=p_estimate,actual_material_minor=cost,packed_at=clock_timestamp(),state='packed' where order_id=p_order;
 return 'packed'; -- Never update public.orders dispatch or send a communication here.
end $function$
;
