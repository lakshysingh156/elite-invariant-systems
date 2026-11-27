create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('monitor-apis-every-5m') where exists (select 1 from cron.job where jobname = 'monitor-apis-every-5m');
