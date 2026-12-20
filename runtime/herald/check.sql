set role anon;
do $$begin
 begin perform public.herald_workspace('planner');raise exception 'anonymous read';exception when insufficient_privilege then null;end;
end$$;
reset role;
set role authenticated;
do $$begin
 begin perform public.herald_workspace('planner');raise exception 'nonmember read';exception when insufficient_privilege then null;end;
end$$;
set fixture.member='yes';
do $$declare p jsonb:='{"plans":[],"peers":[]}'; r jsonb;begin
 begin perform 1 from herald.reports;raise exception 'direct table grant';exception when insufficient_privilege then null;end;
 r:=public.herald_workspace('planner');
 if r->>'revision'<>'0' then raise exception 'missing initial revision';end if;
 perform public.herald_workspace('planner',0,p);
 begin perform public.herald_workspace('planner',0,p);raise exception 'stale insert';exception when sqlstate 'PT409' then null;end;
 perform public.herald_workspace('planner',1,p);
 begin perform public.herald_workspace('planner',1,p);raise exception 'stale update';exception when sqlstate 'PT409' then null;end;
 begin perform public.herald_workspace('planner',2,p||'{"unexpected":1}'::jsonb);raise exception 'unexpected field';exception when invalid_parameter_value then null;end;
 begin perform public.herald_workspace('other');raise exception 'unexpected key';exception when invalid_parameter_value then null;end;
 begin perform public.herald_workspace('traffic',0,p);raise exception 'incorrect report';exception when invalid_parameter_value then null;end;
 r:=public.herald_workspace('planner');
 if r->>'revision'<>'2' or r->'body'<>p then raise exception 'revision lost';end if;
 raise notice 'PASS private storage, actor checks, direct access denial, document types and stale writes';
end$$;
reset role;
