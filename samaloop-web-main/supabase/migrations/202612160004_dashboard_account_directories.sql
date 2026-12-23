-- The dashboard reads current contact information from the existing source tables.
create view public.dashboard_coach_account_directory as
select
  a.profile_id as id,
  p.name,
  coalesce(nullif(btrim(u.email), ''), nullif(btrim(p.contact->>'email'), '')) as email,
  coalesce(nullif(btrim(p.contact->>'phone'), ''), nullif(btrim(u.phone), '')) as phone
from public.coach_accounts a
join public.profiles p on p.id = a.profile_id
join auth.users u on u.id = a.auth_user_id;

create view public.dashboard_public_account_directory as
select
  p.id,
  p.nama_lengkap as name,
  coalesce(nullif(btrim(u.email), ''), nullif(btrim(a.email), '')) as email,
  coalesce(nullif(btrim(p.nomor_telpon), ''), nullif(btrim(u.phone), '')) as phone,
  p.jenis_kelamin as gender,
  u.created_at as registered_at
from public.user_publik p
left join auth.users u on u.id = p.auth_user_id
left join public.users a on a.uid = p.auth_user_id;

revoke all on public.dashboard_coach_account_directory, public.dashboard_public_account_directory
  from public, anon, authenticated;
grant select on public.dashboard_coach_account_directory, public.dashboard_public_account_directory
  to service_role;
