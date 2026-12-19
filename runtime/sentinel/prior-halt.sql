CREATE OR REPLACE FUNCTION marketplace116a.autonomy_halt(op text, job_id uuid, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare approver uuid;
begin
 if op is null or op not in ('Order import','Financial reconciliation')
    or reason is null or reason not in ('integrity','privacy','receipt','lease','authority','repeated-failure')
    or not exists(select from marketplace116a.jobs j where j.id=job_id and j.operation=op)
 then raise exception 'Invalid automation stop' using errcode='22023'; end if;
 select c.authorizer into approver from marketplace116a.capabilities c where c.operation=op;
 update marketplace116.automation a set enabled=false,next_due=null,revision=a.revision+1,
   last_error='Automation stopped for review - '||reason,failures=greatest(a.failures,1)
 where a.operation=op and a.enabled;
 if found and approver is not null then
  insert into marketplace116.activity(actor,env,action,data)
   values(approver,'production','autonomy-safety-stop',jsonb_build_object('operation',op,'job',job_id,'reason',reason));
 end if;
end $function$;
