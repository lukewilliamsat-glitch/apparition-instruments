-- Canonical data comparison. No rows, function bodies or content fingerprints
-- leave the test process. Include repeats and empty tables as distinct cases.
SET search_path = pg_catalog;
SET timezone = 'UTC';
SELECT format(
 $stmt$ SELECT json_build_array('table', %L, count(*), encode(sha256(convert_to(
 coalesce(string_agg(v, chr(10) ORDER BY v COLLATE "C"),''),'UTF8')),'hex'))
 FROM (SELECT to_jsonb(t)::text AS v FROM ONLY %I.%I AS t) q $stmt$,
 n.nspname || '.' || c.relname, n.nspname, c.relname)
FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' AND c.relkind='r'
ORDER BY n.nspname,c.relname
\gexec

SELECT format(
 $stmt$ SELECT json_build_array('sequence',%L,last_value,is_called) FROM %I.%I $stmt$,
 n.nspname || '.' || c.relname, n.nspname, c.relname)
FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' AND c.relkind='S'
ORDER BY n.nspname,c.relname
\gexec

-- Use names rather than cluster-local object IDs. ACL entries are sorted,
-- since GRANT replay can change their physical order. PostgreSQL may
-- store a default ACL as NULL after dump/restore, e.g. when REVOKE removed
-- no existing table rights. Compare effective grants, preserving empty ACLs.
WITH ns AS (
 SELECT * FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname<>'information_schema'
), rel AS (
 SELECT c.* FROM pg_class c JOIN ns n ON n.oid=c.relnamespace
 WHERE c.relkind IN ('r','v','S','p','m')
), entries(kind, definition) AS (
 SELECT 'schema',jsonb_build_array(nspname,pg_get_userbyid(nspowner),
   ARRAY(SELECT jsonb_build_array(pg_get_userbyid(grantor),
      CASE WHEN grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(grantee) END,
      privilege_type, is_grantable) FROM aclexplode(coalesce(nspacl,acldefault('n',nspowner))) a ORDER BY 1)) FROM ns
 UNION ALL SELECT 'relation',jsonb_build_array(oid::regclass::text,relkind,relrowsecurity,
   relforcerowsecurity,pg_get_userbyid(relowner),ARRAY(SELECT jsonb_build_array(pg_get_userbyid(grantor),
      CASE WHEN grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(grantee) END,
      privilege_type, is_grantable) FROM aclexplode(coalesce(relacl,
      acldefault(CASE WHEN relkind='S' THEN 's'::"char" ELSE 'r'::"char" END,relowner))) a ORDER BY 1)) FROM rel
 UNION ALL SELECT 'column',jsonb_build_array(a.attrelid::regclass::text,attname,format_type(atttypid,atttypmod),
   attnotnull,attidentity,attgenerated,pg_get_expr(adbin,adrelid),
   ARRAY(SELECT jsonb_build_array(pg_get_userbyid(grantor),
      CASE WHEN grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(grantee) END,
      privilege_type, is_grantable) FROM aclexplode(attacl) u ORDER BY 1))
 FROM pg_attribute a JOIN rel ON rel.oid=a.attrelid LEFT JOIN pg_attrdef d ON adrelid=attrelid AND adnum=attnum
 WHERE attnum>0 AND NOT attisdropped
 UNION ALL SELECT 'function',jsonb_build_array(p.oid::regprocedure::text,pg_get_userbyid(p.proowner),
   pg_get_functiondef(p.oid),ARRAY(SELECT jsonb_build_array(pg_get_userbyid(grantor),
      CASE WHEN grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(grantee) END,
      privilege_type, is_grantable) FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a ORDER BY 1))
 FROM pg_proc p JOIN ns n ON n.oid=p.pronamespace WHERE p.prokind IN ('f','p')
 UNION ALL SELECT 'constraint',jsonb_build_array(conrelid::regclass::text,conname,convalidated,pg_get_constraintdef(c.oid))
 FROM pg_constraint c JOIN rel ON rel.oid=conrelid
 UNION ALL SELECT 'index',jsonb_build_array(indisvalid,pg_get_indexdef(indexrelid))
 FROM pg_index JOIN rel ON rel.oid=indrelid
 UNION ALL SELECT 'trigger',jsonb_build_array(tgenabled,pg_get_triggerdef(t.oid))
 FROM pg_trigger t JOIN rel ON rel.oid=tgrelid WHERE NOT tgisinternal
 UNION ALL SELECT 'policy',to_jsonb(p) FROM pg_policies p JOIN ns ON p.schemaname=ns.nspname
 UNION ALL SELECT 'role',jsonb_build_array(rolname,rolsuper,rolinherit,rolcreaterole,
   rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconfig)
 FROM pg_roles WHERE rolname NOT LIKE 'pg_%'
)
SELECT json_build_array(kind,count(*),encode(sha256(convert_to(
 string_agg(definition::text,chr(10) ORDER BY definition::text COLLATE "C"),'UTF8')),'hex'))
FROM entries GROUP BY kind ORDER BY kind;
