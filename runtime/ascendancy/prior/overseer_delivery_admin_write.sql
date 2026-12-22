CREATE OR REPLACE FUNCTION public.overseer_delivery_admin_write(p_revision integer, p_action text, p_config jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid:=overseer_delivery.admin(); s overseer_delivery.settings%rowtype; next_config jsonb;
begin
 select * into strict s from overseer_delivery.settings where id for update;
 if p_revision is distinct from s.revision then raise exception 'Delivery settings changed. Reload and review.' using errcode='40001';end if;
 if p_action='draft' then
  perform overseer_delivery.validate(p_config);next_config:=p_config;
  update overseer_delivery.settings set draft=p_config,revision=revision+1 where id;
 elsif p_action='activate' and s.draft is not null and p_config is null then
  perform overseer_delivery.validate(s.draft);next_config:=s.draft;
  update overseer_delivery.settings set active=draft,revision=revision+1 where id;
 elsif p_action='legacy' and p_config is null then
  update overseer_delivery.settings set active=null,revision=revision+1 where id;
 else raise exception 'Invalid delivery change' using errcode='22023';end if;
 insert into overseer_delivery.history(revision,action,actor,before_config,after_config)
 values(s.revision+1,p_action,a,case when p_action='draft' then s.draft else s.active end,next_config);
 return public.overseer_delivery_admin_read();
end $function$
