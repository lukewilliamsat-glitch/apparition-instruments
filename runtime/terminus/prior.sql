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
end $function$;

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
end $function$;

