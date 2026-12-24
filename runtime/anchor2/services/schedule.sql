-- Only a disconnected cron.job fixture exists here. Never execute command.
DO $$ BEGIN
 ASSERT current_database()='sentinel';
 ASSERT NOT EXISTS(SELECT FROM pg_extension WHERE extname IN ('pg_cron','pg_net','http','dblink','postgres_fdw'));
 ASSERT NOT EXISTS(SELECT FROM cron.job WHERE active IS DISTINCT FROM false);
 ASSERT (SELECT count(*)=3 FROM cron.job);
 ASSERT (SELECT count(*)=6 FROM marketplace116.automation WHERE NOT enabled AND next_due IS NULL);
 ASSERT marketplace116a.claim_due(now()) IS NULL;
 ASSERT NOT EXISTS(SELECT FROM marketplace116a.jobs);
 ASSERT NOT EXISTS(SELECT FROM marketplace116a.provider_intent);
 ASSERT NOT EXISTS(SELECT FROM marketplace116.activity);
 ASSERT NOT has_function_privilege('anon','marketplace116a.claim_due(timestamptz)','execute');
 ASSERT NOT has_function_privilege('authenticated','public.marketplace116a_job(uuid,text,text)','execute');
END $$;

-- Enable the mock within a rolled-back transaction. One UTC day at 30s
-- resolution exercises both the start and end boundaries of each cadence.
BEGIN;
UPDATE cron.job SET active=true;
CREATE TEMP TABLE slots AS
 SELECT jobname,second_of_day FROM cron.job CROSS JOIN generate_series(0,86399,30) AS second_of_day
 WHERE active AND CASE schedule
   WHEN '30 seconds' THEN second_of_day%30=0
   WHEN '* * * * *' THEN second_of_day%60=0
   WHEN '30 3 * * *' THEN second_of_day=3*3600+30*60
   ELSE false END;
DO $$ BEGIN
 ASSERT (SELECT count(*)=2880 AND min(second_of_day)=0 AND max(second_of_day)=86370
           FROM slots WHERE jobname='marketplace116a-due');
 ASSERT (SELECT count(*)=1440 AND min(second_of_day)=0 AND max(second_of_day)=86340
           FROM slots WHERE jobname='mock-email');
 ASSERT (SELECT count(*)=1 AND min(second_of_day)=12600 FROM slots WHERE jobname='mock-prune');
 ASSERT (SELECT count(*)=count(DISTINCT (jobname,second_of_day)) FROM slots);
END $$;
SELECT json_object_agg(jobname,n) FROM (SELECT jobname,count(*) n FROM slots GROUP BY jobname) s;
ROLLBACK;
