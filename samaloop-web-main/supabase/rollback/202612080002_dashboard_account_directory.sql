begin;

drop function if exists public.dashboard_public_users(uuid, integer);
drop function if exists public.dashboard_account_counts();
drop view if exists public.dashboard_public_user_directory;

notify pgrst, 'reload schema';

commit;
