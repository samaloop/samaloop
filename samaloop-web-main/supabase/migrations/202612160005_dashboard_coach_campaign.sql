create or replace view public.dashboard_coach_account_directory as
select
  a.profile_id as id,
  p.name,
  coalesce(nullif(btrim(u.email), ''), nullif(btrim(p.contact->>'email'), '')) as email,
  coalesce(nullif(btrim(p.contact->>'phone'), ''), nullif(btrim(u.phone), '')) as phone,
  p.campaign_active
from public.coach_accounts a
join public.profiles p on p.id = a.profile_id
join auth.users u on u.id = a.auth_user_id;
