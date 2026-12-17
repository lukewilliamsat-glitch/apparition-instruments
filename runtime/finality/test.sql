do $$
declare seller text; n bigint; single_qty bigint; pair_qty bigint; physical bigint;
begin
 select subject into strict seller from marketplace116.connection where env='production';
 select count(*),min((x->>'quantity')::bigint) filter(where x->>'units'='1'),max((x->>'quantity')::bigint) filter(where x->>'units'='2')
 into n,single_qty,pair_qty from marketplace116a.outbound_rows('Listing stock',seller) x where x->>'target'='cde-047';
 physical:=(ironclad69.nexus_stock('cde-047')->>'available')::bigint;
 if n<>3 or single_qty is distinct from physical or pair_qty is distinct from physical/2 then raise exception 'Pair and single pool mismatch';end if;
 if has_function_privilege('authenticated','public.nexus_outbound(uuid,text,text,jsonb)','execute') or has_function_privilege('anon','public.nexus_authorize(uuid,text,text,int,int)','execute') then raise exception 'Access regression';end if;
 begin
  perform public.nexus_outbound(null,seller,'attempt','{}');
  raise exception 'Missing lease accepted';
 exception when insufficient_privilege then null;end;
 begin
  perform public.nexus_authorize(null,seller,'Listing stock',5,0);
  raise exception 'Anonymous activation accepted';
 exception when insufficient_privilege then null;end;
end $$;
select (select count(*) from marketplace116a.outbound_rows('Listing stock',(select subject from marketplace116.connection where env='production'))) offers,
(select count(*) from marketplace116a.outbound_rows('Dispatch',(select subject from marketplace116.connection where env='production'))) eligible_dispatches,
(select count(*) from marketplace116a.provider_intent) attempts;
