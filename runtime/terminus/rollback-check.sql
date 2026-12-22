do $check$
begin
 assert not exists(select * from retained_batches except select * from ironclad69.batches);
 assert not exists(select * from retained_movements except select * from ironclad69.movements);
 assert exists(select from pg_trigger where tgrelid='public.inventory'::regclass and tgname='ironclad69_track' and tgenabled='O');
 assert not exists(select from pg_trigger where tgname like 'ironclad69_terminus_%' or tgname='ironclad69_track_terminus_after');
end $check$;
update public.inventory set quantity=quantity-1 where component_id='old';
do $check$ begin assert (select sum(remaining)=4 from ironclad69.batches where component_id='old'); end $check$;
