\set ON_ERROR_STOP on
-- Disposable database only; never run this fixture against any connected project.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; CREATE SCHEMA coronation122b;
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
CREATE TABLE public.orders(id uuid PRIMARY KEY,sales_channel text,owner_user_id uuid,payment_status text,customer jsonb,total_pence bigint,refunded_pence bigint,paid_at timestamptz);
CREATE TABLE coronation122b.rules(id uuid PRIMARY KEY,code text,revision int DEFAULT 1,kind text DEFAULT 'offer',state text DEFAULT 'active',starts_at timestamptz,ends_at timestamptz,priority int DEFAULT 0,name text, data jsonb);
CREATE TABLE public.components(id text, category text,active bool,individually bool,sku text,sale_price bigint);
CREATE FUNCTION coronation122b.require_int(p jsonb,lo int,hi int) RETURNS int LANGUAGE plpgsql AS $$DECLARE n int;BEGIN n:=(p::text)::int;IF n<lo OR n>hi OR n IS NULL THEN RAISE EXCEPTION 'Invalid fixture integer';END IF;RETURN n;END$$;
CREATE TABLE coronation122b.claims(order_id uuid PRIMARY KEY,rule_id uuid,rule_revision int,released_at timestamptz);
CREATE TABLE coronation122b.checkout_quotes(order_id uuid PRIMARY KEY,discount_minor bigint,offers jsonb);
CREATE FUNCTION coronation122b.admin_actor() RETURNS uuid LANGUAGE plpgsql AS $$BEGIN IF current_setting('fixture.admin',true) IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'not admin';END IF;RETURN '00000000-0000-4000-8000-000000000001';END$$;
CREATE FUNCTION public.coronation122b_save_rule(p_id uuid,p_expected int,p_rule jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$DECLARE r coronation122b.rules;BEGIN
 IF p_rule->>'code'<>'APPARITION10' OR p_rule#>>'{data,stacking}'<>'exclusive' OR p_rule#>>'{data,tiers,0,value}'<>'1000' THEN RAISE EXCEPTION 'Wrong campaign config';END IF;
 UPDATE coronation122b.rules SET state=p_rule->>'state',revision=revision+1,data=p_rule->'data' WHERE id=p_id AND revision=p_expected RETURNING * INTO STRICT r;
 RETURN to_jsonb(r);
END$$;
\ir migration.sql
INSERT INTO coronation122b.rules(id,code) VALUES ('00000000-0000-4000-8000-000000000001','APPARITION10'),('00000000-0000-4000-8000-000000000002','OTHER');
INSERT INTO auth.users VALUES ('10000000-0000-4000-8000-000000000001',' Buyer@EXAMPLE.test ',now()),('10000000-0000-4000-8000-000000000002','buyer@example.test',now()),('10000000-0000-4000-8000-000000000003','past@example.test',now()),('10000000-0000-4000-8000-000000000004','unverified@example.test',null);
INSERT INTO public.orders VALUES
 ('20000000-0000-4000-8000-000000000001','WEBSITE','10000000-0000-4000-8000-000000000001','unpaid','{}',499,0,null),
 ('20000000-0000-4000-8000-000000000002','WEBSITE','10000000-0000-4000-8000-000000000001','unpaid','{}',499,0,null),
 ('20000000-0000-4000-8000-000000000003','WEBSITE','10000000-0000-4000-8000-000000000002','unpaid','{}',499,0,null),
 ('20000000-0000-4000-8000-000000000004','WEBSITE','10000000-0000-4000-8000-000000000003','unpaid','{}',499,0,null),
 ('20000000-0000-4000-8000-000000000005','WEBSITE',null,'refunded','{"email":" Past@EXAMPLE.test "}',499,499,now()),
 ('20000000-0000-4000-8000-000000000006','WEBSITE',null,'unpaid','{}',499,0,null),
 ('20000000-0000-4000-8000-000000000007','WEBSITE','10000000-0000-4000-8000-000000000004','unpaid','{}',499,0,null),
 ('20000000-0000-4000-8000-000000000008','EBAY',null,'paid','{"email":"buyer@example.test"}',499,0,now()),
 ('20000000-0000-4000-8000-000000000009','WEBSITE','10000000-0000-4000-8000-000000000001','unpaid','{}',499,0,null);
INSERT INTO coronation122b.checkout_quotes SELECT id,50,jsonb_build_array(jsonb_build_object('id','00000000-0000-4000-8000-000000000001','discountMinor',50)) FROM public.orders;
INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',1);
DO $$DECLARE suffix text; rejected boolean; BEGIN
 FOREACH suffix IN ARRAY ARRAY['2','3','4','6','7'] LOOP
  rejected:=false; BEGIN INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES (('20000000-0000-4000-8000-00000000000'||suffix)::uuid,'00000000-0000-4000-8000-000000000001',1); EXCEPTION WHEN SQLSTATE 'PT409' THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Claim % should be rejected',suffix;END IF;
 END LOOP;
END$$;
-- Direct fixture release models the existing verified expiry trigger. Other checkout lifecycle is not tested here.
UPDATE coronation122b.claims SET released_at=now() WHERE order_id='20000000-0000-4000-8000-000000000001';
INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',1);
UPDATE public.orders SET payment_status='paid',paid_at=now(),customer='{"email":"buyer@example.test"}' WHERE id='20000000-0000-4000-8000-000000000003';
DO $$DECLARE rejected boolean:=false;BEGIN
 BEGIN INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES ('20000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000001',1); EXCEPTION WHEN SQLSTATE 'PT409' THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Paid customer was accepted'; END IF;
END$$;
-- Other code retains original behaviour for guest.
INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES ('20000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000002',1);
DO $$DECLARE denied boolean:=false; result jsonb; BEGIN
 BEGIN PERFORM public.welcome_campaign_summary(current_date-1,current_date+1);EXCEPTION WHEN OTHERS THEN denied:=true;END;
 IF NOT denied THEN RAISE EXCEPTION 'Non-admin report allowed';END IF;
 PERFORM set_config('fixture.admin','true',true);
 result:=public.welcome_campaign_summary(current_date-1,current_date+1);
 IF result->>'redemptions'<>'1' OR result->>'grossMinor'<>'499' OR result->>'discountMinor'<>'50' THEN RAISE EXCEPTION 'Unexpected report %',result;END IF;
 IF has_function_privilege('anon','public.welcome_campaign_summary(date,date)','execute') THEN RAISE EXCEPTION 'Anonymous report grant';END IF;
END$$;

UPDATE coronation122b.rules SET name='Welcome',data='{"all":true,"products":[],"categories":[],"exclude":[],"stacking":"exclusive","tiers":[{"minimum":1,"type":"percent","value":1000}]}' WHERE code='APPARITION10';
INSERT INTO public.components VALUES ('c1','capacitors',true,true,'SKU1',399),('c2','capacitors',true,true,'SKU2',499),('c3','capacitors',true,true,'SKU3',749);
DO $$DECLARE p record; result jsonb;BEGIN
 FOR p IN SELECT * FROM public.components LOOP
  result:=coronation122b.price(jsonb_build_array(jsonb_build_object('type','component','productId',p.id,'sku',p.sku,'currency','GBP','quantity',1,'unitPrice',p.sale_price)),'apparition10');
  IF (result->>'discountMinor')::int<>(p.sale_price*1000+5000)/10000 THEN RAISE EXCEPTION 'Incorrect rounded price %',result;END IF;
 END LOOP;
 result:=coronation122b.price('[{"type":"kit","productId":"kit","currency":"GBP","quantity":1,"unitPrice":2499,"snapshot":{"pricing":{"total":2499,"lines":[{"key":"base","price":2499}]},"stockRequirements":[]}}]','APPARITION10');
 IF result->>'discountMinor'<>'250' OR result#>>'{items,0,snapshot,pricing,total}'<>'2499' OR result#>>'{items,0,snapshot,pricing,originalUnitPrice}'<>'2499' THEN RAISE EXCEPTION 'Kit pricing snapshot was not preserved %',result;END IF;
 IF public.welcome_first_order_eligible('10000000-0000-4000-8000-000000000001') OR public.welcome_first_order_eligible('10000000-0000-4000-8000-000000000003') THEN RAISE EXCEPTION 'Existing customer eligibility not denied';END IF;
 IF has_function_privilege('authenticated','public.welcome_first_order_eligible(uuid)','execute') THEN RAISE EXCEPTION 'Eligibility should be server-only';END IF;
END$$;

-- Exercise the config wrapper against a stub of the existing revisioned save RPC.
DO $$DECLARE result jsonb; failed boolean:=false;BEGIN
 PERFORM set_config('fixture.admin','true',true);
 result:=public.welcome_campaign_config('paused',1);
 IF result->>'state'<>'paused' OR result->>'revision'<>'2' THEN RAISE EXCEPTION 'Campaign pause did not return saved revision';END IF;
 BEGIN PERFORM public.welcome_campaign_config('active',1);EXCEPTION WHEN SQLSTATE '40001' THEN failed:=true;END;
 IF NOT failed THEN RAISE EXCEPTION 'Stale campaign revision allowed';END IF;
 result:=public.welcome_campaign_config('active',2);
 IF result->>'state'<>'active' OR result->>'revision'<>'3' THEN RAISE EXCEPTION 'Campaign activation did not return saved revision';END IF;
END$$;
INSERT INTO auth.users VALUES ('10000000-0000-4000-8000-000000000005','stack@example.test',now());
INSERT INTO public.orders VALUES ('20000000-0000-4000-8000-000000000010','WEBSITE','10000000-0000-4000-8000-000000000005','unpaid','{}',499,0,null);
INSERT INTO coronation122b.checkout_quotes VALUES ('20000000-0000-4000-8000-000000000010',100,'[{"id":"00000000-0000-4000-8000-000000000001","discountMinor":50}]');
DO $$DECLARE rejected boolean:=false;BEGIN
 BEGIN INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES ('20000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001',3);EXCEPTION WHEN SQLSTATE 'PT409' THEN rejected:=true;END;
 IF NOT rejected THEN RAISE EXCEPTION 'Stacked welcome offer was accepted';END IF;
END$$;
