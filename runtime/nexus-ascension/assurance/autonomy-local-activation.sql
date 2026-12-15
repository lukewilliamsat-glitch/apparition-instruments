-- One-time scoped activation, callable only by the authenticated interactive
-- Edge handler's server role after fresh UK seller identity verification.
CREATE OR REPLACE FUNCTION public.marketplace116a_activate_local(p_actor uuid,p_subject text,p_operation text,p_revision integer,p_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' SET lock_timeout TO '2s' SET statement_timeout TO '10s'
AS $function$
declare retrieval text; seller marketplace116.connection%rowtype; pref marketplace116.automation%rowtype; proof marketplace116a.jobs%rowtype; receipt jsonb; last_consent timestamptz;
begin
 if p_operation not in ('Order import','Financial reconciliation') or p_operation is null or p_actor is null or p_minutes not in (5,10,15,30,60) or p_minutes is null or p_revision is null then raise exception 'Supported local operation and revision required' using errcode='22023';end if;
 retrieval:=case p_operation when 'Order import' then 'Order retrieval' else 'Financial retrieval' end;
 perform 1 from public.admin_members a where a.user_id=p_actor for share;
 if not found then raise exception 'Current Admin required' using errcode='42501';end if;
 select * into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if not found or seller.subject is distinct from p_subject then raise exception 'Current seller consent required' using errcode='42501';end if;
 lock table marketplace116a.privacy_events in share mode;
 if exists(select from marketplace116a.privacy_events where outcome is null) then raise exception 'Privacy review pending' using errcode='42501';end if;
 select * into pref from marketplace116.automation a where a.operation=p_operation for update;
 if not found or pref.revision is distinct from p_revision or pref.enabled then raise exception 'Setting changed; refresh' using errcode='40001';end if;
 -- Reuse the actual successful retrieval receipt, not a fabricated provider proof.
 select max(a.at) into last_consent from marketplace116.activity a where a.env='production' and a.action='seller-consent';
 select j.* into proof from marketplace116a.jobs j
 join marketplace116.automation a on a.operation=j.operation and a.last_success=j.finished_at and a.enabled and a.failures=0
 join marketplace116a.capabilities c on c.operation=j.operation
 join public.admin_members m on m.user_id=c.authorizer
 where j.operation=retrieval and j.status='succeeded' and j.code='OK'
  and last_consent is not null and j.finished_at>=last_consent
  and j.finished_at between clock_timestamp()-interval '2 hours' and clock_timestamp()
  and c.provider_verified_at is not null
 order by j.finished_at desc limit 1;
 if not found then raise exception 'Fresh successful authorised retrieval required' using errcode='42501';end if;
 if exists(select from marketplace116a.jobs j where j.operation=p_operation and j.status in ('queued','running')) then raise exception 'Existing work lease' using errcode='40001';end if;
 -- Existing grants are never silently reassigned; only new scoped grants are minted.
 if exists(select from marketplace116a.capabilities where operation=p_operation) then raise exception 'Capability already exists; use existing settings' using errcode='40001';end if;
 insert into marketplace116a.capabilities(operation,authorizer,provider_verified_at,evidence)
 values(p_operation,p_actor,proof.finished_at,'Authenticated Admin local automation consent; successful '||retrieval||' job '||proof.id::text);
 receipt:=public.marketplace116a_admin(p_actor,'production','settings',jsonb_build_object('operation',p_operation,'enabled',true,'minutes',p_minutes,'revision',p_revision));
 if receipt->>'enabled' is distinct from 'true' or (receipt->>'revision')::integer<>p_revision+1 then raise exception 'Activation receipt unavailable';end if;
 insert into marketplace116.activity(actor,env,action,data) values(p_actor,'production','autonomy-local-authorized',jsonb_build_object('operation',p_operation,'proofJob',proof.id,'providerVerifiedAt',proof.finished_at,'revision',p_revision+1));
 return receipt;
end $function$;
REVOKE ALL ON FUNCTION public.marketplace116a_activate_local(uuid,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.marketplace116a_activate_local(uuid,text,text,integer,integer) TO service_role;
