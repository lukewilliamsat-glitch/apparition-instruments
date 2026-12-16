-- Pure document projection only. Uses the existing canonical evidence format.
-- Unknown is not zero, estimated is not historical proof.
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_cost_document(p_document jsonb,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path TO ''
AS $function$
DECLARE doc jsonb:=p_document; line jsonb; key text; selected jsonb; w jsonb; e jsonb; count_w int; count_e int; i int:=0; value numeric; state text; source text;
BEGIN
 IF jsonb_typeof(doc->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(doc->'lines') NOT BETWEEN 1 AND 10 OR jsonb_typeof(p_evidence) IS DISTINCT FROM 'object' THEN RETURN doc;END IF;
 FOR line IN SELECT x FROM jsonb_array_elements(doc->'lines') x LOOP
  IF line->>'costState'='unknown' AND line->>'unitCostMicro' IS NULL AND line->>'id'='line-'||i::text AND (line->'costProvenance' IS NULL OR line->'costProvenance'='null'::jsonb) THEN
   SELECT count(*),min(x::text)::jsonb INTO count_w,w FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_evidence->'weighted')='array' THEN p_evidence->'weighted' ELSE '[]'::jsonb END) x
    WHERE x->>'line_index'=i::text AND x->>'component_id'=line->>'productId' AND x->>'quantity'=line->>'quantity';
   SELECT count(*),min(x::text)::jsonb INTO count_e,e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_evidence->'estimate')='array' THEN p_evidence->'estimate' ELSE '[]'::jsonb END) x
    WHERE x->>'line_index'=i::text AND x->>'component_id'=line->>'productId' AND x->>'quantity'=line->>'quantity';
   value:=NULL;state:=NULL;source:=NULL;
   IF count_w=1 AND jsonb_typeof(w->'unit_micro')='number' AND w->>'unit_micro'~'^[0-9]{1,13}$' THEN
    value:=(w->>'unit_micro')::numeric;state:='confirmed';source:='IRONCLAD frozen order acquisition evidence';
   ELSIF count_w=0 AND count_e=1 AND e->>'coverage'='full' AND jsonb_typeof(e->'unit_micro')='number' AND e->>'unit_micro'~'^[0-9]{1,13}$' THEN
    value:=(e->>'unit_micro')::numeric;state:='estimated';source:='IRONCLAD current weighted-average estimate; sale-time evidence unavailable';
   END IF;
   IF value BETWEEN 0 AND 1000000000000 THEN
    doc:=jsonb_set(doc,ARRAY['lines',i::text],line||jsonb_build_object('unitCostMicro',value,'costState',state,'costSource',source),false);
   END IF;
  END IF;
  i:=i+1;
 END LOOP;
 IF p_evidence->'fulfilmentIssues'='[]'::jsonb THEN
  FOREACH key IN ARRAY ARRAY['packaging','shipping'] LOOP
   selected:=p_evidence->key;
   IF doc#>>ARRAY['costs',key,'state']='unknown' AND doc#>>ARRAY['costs',key,'minor'] IS NULL AND selected->>'state'='confirmed'
    AND jsonb_typeof(selected->'minor')='number' AND selected->>'minor'~'^[0-9]{1,10}$'
    AND (key='packaging' AND selected->>'source' LIKE 'QUARTERMASTER packing %' OR key='packaging' AND selected->>'source' LIKE 'QUARTERMASTER historical packaging %'
     OR key='shipping' AND selected->>'source' LIKE 'QUARTERMASTER postage %' OR key='shipping' AND selected->>'source' LIKE 'QUARTERMASTER historical postage %')
   THEN doc:=jsonb_set(doc,ARRAY['costs',key],selected,false);END IF;
  END LOOP;
 END IF;
 RETURN doc;
END $function$;
REVOKE ALL ON FUNCTION marketplace116a.autonomy_cost_document(jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;
