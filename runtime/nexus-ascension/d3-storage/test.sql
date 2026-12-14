\set ON_ERROR_STOP on
do $$
declare base jsonb:='{"id":"fee-1","ref":"11-11111-11111","amount":24,"kind":"NON_SALE_CHARGE","feeType":"AD_FEE","direction":"DEBIT"}'; sparse jsonb; v text; count_rows int; data jsonb;
begin
 sparse:=base||'{"ref":"","amount":null}'::jsonb;
 v:=evidence_fixture.observe('production','seller-A','fee-1',base,'11-11111-11111');assert v='verified';
 v:=evidence_fixture.observe('production','seller-A','fee-1',sparse);assert v='verified';
 select source into data from evidence_fixture.current_evidence where subject='seller-A';assert data->>'ref'='11-11111-11111' and data->>'amount'='24';
 perform evidence_fixture.observe('production','seller-A','fee-1',sparse);
 select count(*) into count_rows from evidence_fixture.observation where subject='seller-A';assert count_rows=2;
 v:=evidence_fixture.observe('production','seller-A','fee-1',base||'{"ref":"22-22222-22222"}'::jsonb,'22-22222-22222');assert v='conflict';
 v:=evidence_fixture.observe('production','seller-A','fee-1',base,'11-11111-11111');assert v='conflict';
 select source into data from evidence_fixture.current_evidence where subject='seller-A';assert data->>'ref'='11-11111-11111' and data->>'amount'='24';
 v:=evidence_fixture.observe('production','seller-B','fee-1',sparse);assert v='unknown';
 v:=evidence_fixture.observe('production','seller-B','fee-1',base);assert v='legacy';
 v:=evidence_fixture.observe('production','seller-B','fee-1',base,'11-11111-11111');assert v='verified';
 v:=evidence_fixture.observe('production','seller-B','fee-1',base||'{"amount":25}'::jsonb,'11-11111-11111');assert v='conflict';
 v:=evidence_fixture.observe('sandbox','seller-B','fee-1',base);assert v='legacy';
 begin perform evidence_fixture.observe('production','seller-A','wrong',base);raise exception 'accepted wrong transaction';exception when invalid_parameter_value then null;end;
 begin perform evidence_fixture.observe('production','seller-A','fee-1',base,'22-22222-22222');raise exception 'accepted false proof';exception when invalid_parameter_value then null;end;
 assert (select count(*) from evidence_fixture.current_evidence)=3;
end $$;
select 'D3 STORAGE prototype: sparse replay, sticky conflicts, monetary preservation, proof distinction, seller/environment separation, exact replay and invalid identity passed' as result;
