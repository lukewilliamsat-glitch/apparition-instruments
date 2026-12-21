-- Disposable PostgreSQL database only. Minimal relations around the existing
-- receipt, weighted pool, reservation and movement trigger contracts.
do $$begin
 if not exists(select from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated;end if;
end$$;
create schema auth;
create schema ironclad69;
create schema dominion79;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
create table public.admin_members(user_id uuid);
create table public.components(id text primary key,sku text,name text,category text);
create table public.inventory(component_id text primary key,quantity bigint,stock_unit text default 'item',updated_at timestamptz);
create table ironclad69.tracking(component_id text primary key,revision bigint default 1);
create table ironclad69.stock_context(component_id text primary key,kind text,reason text,actor uuid,source uuid,line_id uuid,cost_minor bigint,lot text,evidence text);
create table ironclad69.movements(component_id text,kind text,previous bigint,delta bigint,resulting bigint,reason text,actor uuid,source uuid);
create table ironclad69.batches(id uuid primary key default gen_random_uuid(),component_id text,origin text,quantity bigint,remaining bigint check(remaining between 0 and quantity),receipt_id uuid,line_id uuid,lot text,notes text,cost_minor bigint,evidence text,received_at timestamptz default now(),cost_evidence_date date);
create table ironclad69.opening_evidence(batch_id uuid,total_minor bigint,effective_date date,evidence text);
create table ironclad69.receipts(id uuid,po_id uuid);
create table ironclad69.purchase_orders(id uuid,state text);
create table ironclad69.purchase_lines(id uuid,po_id uuid,component_id text,quantity bigint,received bigint);
create table ironclad69.measurements(id uuid,batch_id uuid,quality text,slot int);
create table ironclad69.set_members(unit_id uuid,set_id uuid,active boolean);
create table ironclad69.sets(id uuid,state text);
create table ironclad69.pool_before_change(transaction_id xid8,component_id text,pool jsonb,primary key(transaction_id,component_id));
create table dominion79.consuming(transaction_id xid8,order_id uuid);
create table dominion79.hold_lines(order_id uuid,component_id text,quantity bigint,picked_units uuid[]);
create table dominion79.holds(order_id uuid,state text);
create table dominion79.active_units(order_id uuid,unit_id uuid);
create function ironclad69.reservations(text) returns bigint language sql as $$select 0::bigint$$;
CREATE OR REPLACE FUNCTION ironclad69.capture_pool_before_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare component text:=case when tg_op='INSERT' then new.component_id else old.component_id end;
begin
 if not exists(select 1 from ironclad69.pool_before_change
    where transaction_id=pg_current_xact_id() and component_id=component) then
  insert into ironclad69.pool_before_change(transaction_id,component_id,pool)
  values(pg_current_xact_id(),component,ironclad69.weighted_pool(component)) on conflict do nothing;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.weighted_pool(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- The single landed acquisition pool. No separate material valuation.
  with units as (
    select b.remaining,b.quantity,
      case when b.cost_minor>=0 and b.quantity>0 and b.remaining between 1 and b.quantity
        and (
          (b.origin='receipt' and r.id is not null and po.state in ('partial','received')
           and l.component_id=b.component_id and l.received between b.quantity and l.quantity
           and e.batch_id is null)
          or (b.origin='opening' and e.total_minor=b.cost_minor and e.effective_date=b.cost_evidence_date
           and length(btrim(e.evidence))>=8 and e.evidence=b.evidence
           and e.evidence !~* 'material[ -]only|raw[ -]materials?')
        ) then b.cost_minor end landed_minor
    from ironclad69.batches b
    left join ironclad69.receipts r on r.id=b.receipt_id
    left join ironclad69.purchase_orders po on po.id=r.po_id
    left join ironclad69.purchase_lines l on l.id=b.line_id and l.po_id=po.id
    left join ironclad69.opening_evidence e on e.batch_id=b.id
    where b.component_id=p_component and b.remaining>0
  )
  select jsonb_build_object('units',coalesce(sum(remaining),0),
    'costedUnits',coalesce(sum(remaining) filter(where landed_minor is not null),0),
    'knownValueMinor',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))),
    'unitMicro',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))*10000 /
      nullif(sum(remaining) filter(where landed_minor is not null),0)))
  from units
$function$
;
CREATE OR REPLACE FUNCTION ironclad69.actor()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare a uuid:=auth.uid();
begin
 if a is null or not exists(select from public.admin_members where user_id=a) then
  raise exception 'Admin membership required' using errcode='42501';
 end if;
 return a;
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.enrol(c text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n bigint;
begin
 select quantity into strict n from public.inventory where component_id=c and stock_unit='item' for update;
 insert into ironclad69.tracking(component_id) values(c) on conflict do nothing;
 if not found then return;end if;
 if n>0 then insert into ironclad69.batches(component_id,origin,quantity,remaining) values(c,'opening',n,n);end if;
 insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor)
 values(c,'opening',0,n,n,'Opening count; acquisition cost unknown',auth.uid());
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.track_inventory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ctx ironclad69.stock_context%rowtype; delta bigint:=new.quantity-old.quantity; needed bigint; retired bigint; b record; exact_order uuid; exact_units uuid[]; exact_count bigint;
begin
 if not exists(select from ironclad69.tracking where component_id=new.component_id) then return new;end if;
 if new.stock_unit is distinct from old.stock_unit then raise exception 'Tracked inventory must retain its stock unit';end if;
 if delta=0 then return new;end if;
 delete from ironclad69.stock_context where component_id=new.component_id returning * into ctx;
 if delta>0 then
  insert into ironclad69.batches(component_id,origin,receipt_id,line_id,lot,notes,quantity,remaining,cost_minor,evidence)
  values(new.component_id,case when ctx.kind='receipt' then 'receipt' else 'adjustment' end,
   case when ctx.kind='receipt' then ctx.source end,ctx.line_id,coalesce(ctx.lot,''),coalesce(ctx.reason,''),delta,delta,ctx.cost_minor,coalesce(ctx.evidence,''));
 else
  needed:=-delta;
  -- Only a current reservation-aware settlement may select exact measured units.
  -- The existing physical inventory update and its audit remain authoritative.
  select l.order_id,l.picked_units into exact_order,exact_units
   from dominion79.consuming c join dominion79.hold_lines l using(order_id)
   join dominion79.holds h using(order_id)
   where c.transaction_id=pg_current_xact_id_if_assigned() and l.component_id=new.component_id
     and h.state='held' and cardinality(l.picked_units)>0;
  if found then
   if cardinality(exact_units)<>needed or cardinality(exact_units)<>(select count(distinct u) from unnest(exact_units) u)
     or (select count(*) from dominion79.active_units a where a.order_id=exact_order and a.unit_id=any(exact_units))<>needed
     then raise exception 'Exact measured settlement identity does not reconcile' using errcode='23514';end if;
   -- The consume routine has already released the chosen set, but not its active pick identities.
   perform 1 from ironclad69.measurements m where m.id=any(exact_units) order by m.id for update;
   select count(*) into exact_count from ironclad69.measurements m join ironclad69.batches q on q.id=m.batch_id
    where m.id=any(exact_units) and m.quality='accepted' and q.component_id=new.component_id
      and not exists(select from ironclad69.set_members sm where sm.unit_id=m.id and sm.active);
   if exact_count<>needed then raise exception 'Exact measured units changed or remain protected' using errcode='23514';end if;
   for b in select m.batch_id,count(*) as picked from ironclad69.measurements m
    where m.id=any(exact_units) group by m.batch_id order by m.batch_id
   loop
    update ironclad69.batches q set remaining=q.remaining-b.picked
     where q.id=b.batch_id and q.component_id=new.component_id and q.remaining>=b.picked
      and q.remaining-b.picked >= (select count(*) from ironclad69.measurements m2
       where m2.batch_id=q.id and m2.quality<>'retired' and not(m2.id=any(exact_units)));
    if not found then raise exception 'Exact measured batch balance does not reconcile' using errcode='23514';end if;
   end loop;
   update ironclad69.measurements set quality='retired' where id=any(exact_units) and quality='accepted';
   get diagnostics exact_count=row_count;
   if exact_count<>needed then raise exception 'Exact measured retirement does not reconcile' using errcode='23514';end if;
   needed:=0;
  else
  for b in
   select q.id,q.remaining,count(m.id) filter(where m.quality<>'retired') live,
    count(m.id) filter(where m.quality not in('retired','accepted') or sm.unit_id is not null) protected
   from ironclad69.batches q left join ironclad69.measurements m on m.batch_id=q.id
   left join ironclad69.set_members sm on sm.unit_id=m.id and sm.active
   where q.component_id=new.component_id and q.remaining>0
   group by q.id
   order by case q.origin when 'opening' then 0 when 'adjustment' then 1 else 2 end,q.received_at,q.id
  loop
   delta:=least(b.remaining-b.protected,needed);
   if delta<=0 then continue;end if;
   retired:=greatest(0,delta-(b.remaining-b.live));
   if retired>0 then
    update ironclad69.measurements m set quality='retired' where m.id in(
     select s.id from ironclad69.measurements s where s.batch_id=b.id and s.quality='accepted'
     and not exists(select from ironclad69.set_members sm where sm.unit_id=s.id and sm.active)
     order by s.slot,s.id limit retired);
   end if;
   update ironclad69.batches set remaining=remaining-delta where id=b.id;
   needed:=needed-delta;exit when needed=0;
  end loop;
  if needed>0 then raise exception 'Count would consume allocated or quality-held stock' using errcode='23514';end if;
  end if;
 end if;
 update ironclad69.tracking set revision=revision+1 where component_id=new.component_id;
 insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor,source)
 values(new.component_id,coalesce(ctx.kind,'upstream'),old.quantity,new.quantity-old.quantity,new.quantity,
  coalesce(ctx.reason,'Authoritative stock change from existing inventory path; allocation inferred, not physical lot proof'),
  coalesce(ctx.actor,auth.uid()),ctx.source);
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION ironclad69.change_qty(c text, expected bigint, n bigint, kind text, why text, a uuid, src uuid, line uuid DEFAULT NULL::uuid, cost bigint DEFAULT NULL::bigint, lot text DEFAULT ''::text, evidence text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare current_quantity bigint;
begin
 perform ironclad69.enrol(c);
 select quantity into strict current_quantity from public.inventory where component_id=c for update;
 if expected is not null and current_quantity<>expected then raise exception 'Stock changed; refresh before adjusting' using errcode='PT409';end if;
 if n<0 or n>9007199254740991 then raise exception 'Unsafe resulting stock quantity';end if;
 if n=current_quantity then return;end if;
 insert into ironclad69.stock_context values(c,kind,why,a,src,line,cost,lot,evidence);
 update public.inventory set quantity=n,updated_at=now() where component_id=c;
 if exists(select from ironclad69.stock_context where component_id=c) then raise exception 'No inventory receipt recorded';end if;
end $function$
;
CREATE OR REPLACE FUNCTION dominion79.guard_inventory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare own uuid; begin
 if new.quantity>=old.quantity then return new;end if;
 select h.order_id into own from dominion79.consuming h join dominion79.hold_lines l using(order_id)
  where h.transaction_id=pg_current_xact_id_if_assigned() and l.component_id=old.component_id;
 if new.quantity<dominion79.unavailable(old.component_id,own) then
   raise exception 'Count would breach reserved or protected stock' using errcode='23514';
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION dominion79.unavailable(c text, own uuid DEFAULT NULL::uuid)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select
  (select count(*) from ironclad69.measurements m join ironclad69.batches b on b.id=m.batch_id where b.component_id=c and
   (m.quality in ('quarantine','rejected') or exists(select 1 from ironclad69.set_members sm join ironclad69.sets s on s.id=sm.set_id where sm.unit_id=m.id and sm.active and s.state='allocated')))
  + (select coalesce(sum(l.quantity-cardinality(l.picked_units)),0)::bigint from dominion79.hold_lines l join dominion79.holds h using(order_id)
     where l.component_id=c and h.state='held' and h.order_id is distinct from own)
  + (case when to_regnamespace('commerce67') is not null then ironclad69.reservations(c) else 0 end);
$function$
;
create trigger protect before update on public.inventory for each row execute function dominion79.guard_inventory();
create trigger tracking after update on public.inventory for each row execute function ironclad69.track_inventory();
create trigger pool before insert or update or delete on ironclad69.batches for each row execute function ironclad69.capture_pool_before_change();
