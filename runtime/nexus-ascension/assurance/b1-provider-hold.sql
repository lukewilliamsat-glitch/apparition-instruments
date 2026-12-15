-- First-wave safety overlay. Does not modify any saved financial record.
-- Remove only through a separately accepted provider evidence replacement.
do $hold$
declare src text; anchor text:=' calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);';
 replacement text:=$patch$ if exists(select from jsonb_array_elements(doc->'fees') fee
   where (fee->>'category'='advertising' or (fee->'includes') ? 'advertising')
   and coalesce(fee->>'source','') like 'Signed eBay Finances evidence%') then
  problems:=array_append(problems,'Signed advertising attribution requires reconciliation');
 end if;
 calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);$patch$;
begin
 src:=pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure);
 if array_length(string_to_array(src,anchor),1)<>2 then raise exception 'First-wave provider hold source mismatch';end if;
 execute replace(src,anchor,replacement);
end $hold$;
