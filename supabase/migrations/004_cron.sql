create extension if not exists pg_cron;
select cron.schedule('expire-holds', '*/5 * * * *', $$select expire_holds()$$);
