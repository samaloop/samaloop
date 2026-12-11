begin;

drop trigger if exists samaloop_coach_account_created on auth.users;
drop function if exists public.provision_coach_account();
drop function if exists public.claim_coach_invitation(uuid,text);
drop function if exists public.coach_invited_profile(text,text);
drop table if exists public.coach_invitations;

create table public.coach_registration_codes (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null,
  code_hash text not null check (code_hash ~ '^[a-f0-9]{64}$'),
  claim_id uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null,
  sent_at timestamptz not null,
  window_started_at timestamptz not null,
  sends integer not null,
  attempts integer not null default 0,
  verified_at timestamptz
);

alter table public.coach_registration_codes enable row level security;
revoke all on public.coach_registration_codes from public, anon, authenticated;

create function public.coach_profile_for_registration(p_email text)
returns uuid language sql stable security definer set search_path = '' as $$
  select (array_agg(p.id))[1]
  from public.profiles p
  where lower(btrim(p.contact->>'email')) = p_email
  having count(*) = 1
    and not bool_or(exists (select 1 from public.coach_accounts a where a.profile_id = p.id));
$$;

create function public.issue_coach_registration_code(p_email text, p_code_hash text)
returns boolean language sql security definer set search_path = '' as $$
  with issued as (
    insert into public.coach_registration_codes as codes
      (profile_id, email, code_hash, expires_at, sent_at, window_started_at, sends)
    select profile_id, p_email, p_code_hash, now() + interval '10 minutes', now(), now(), 1
    from public.coach_profile_for_registration(p_email) as eligible(profile_id)
    where profile_id is not null
    on conflict (profile_id) do update set
      email = excluded.email, code_hash = excluded.code_hash, claim_id = excluded.claim_id,
      expires_at = excluded.expires_at, sent_at = excluded.sent_at, attempts = 0, verified_at = null,
      window_started_at = case when codes.window_started_at <= now() - interval '1 hour' then now() else codes.window_started_at end,
      sends = case when codes.window_started_at <= now() - interval '1 hour' then 1 else codes.sends + 1 end
    where codes.sent_at <= now() - interval '1 minute'
      and (codes.sends < 5 or codes.window_started_at <= now() - interval '1 hour')
    returning 1
  )
  select exists (select 1 from issued);
$$;

-- Use a normal return for a mismatch so its attempt is committed.
create function public.verify_coach_registration_code(p_email text, p_code_hash text)
returns jsonb language sql security definer set search_path = '' as $$
  with checked as (
    update public.coach_registration_codes
    set attempts = attempts + 1,
      verified_at = case when code_hash = p_code_hash then now() else verified_at end
    where profile_id = public.coach_profile_for_registration(p_email)
      and email = p_email and expires_at > now() and attempts < 5
    returning claim_id, code_hash = p_code_hash as matched
  )
  select jsonb_build_object('claimId', claim_id, 'hasAccount', exists (
    select 1 from auth.users where lower(btrim(email)) = p_email and is_sso_user is not true
  ))
  from checked where matched;
$$;

create function public.claim_coach_registration(p_user uuid, p_claim uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_code public.coach_registration_codes;
begin
  select lower(btrim(email)) into v_email from auth.users
    where id = p_user and email_confirmed_at is not null;
  select * into v_code from public.coach_registration_codes where claim_id = p_claim for update;
  if v_code.profile_id is null or v_email is distinct from v_code.email
      or v_code.verified_at is null or v_code.expires_at <= now() then
    raise exception 'COACH_REGISTRATION_INVALID' using errcode = '42501';
  end if;
  perform 1 from public.profiles where id = v_code.profile_id
    and lower(btrim(contact->>'email')) = v_email for update;
  if not found or public.coach_profile_for_registration(v_email) is distinct from v_code.profile_id
    or exists (select 1 from public.users where uid = p_user and coalesce(role, '') not in ('user', 'coach')) then
    raise exception 'COACH_REGISTRATION_INVALID' using errcode = '42501';
  end if;
  insert into public.coach_accounts (auth_user_id, profile_id) values (p_user, v_code.profile_id);
  update public.users set role = 'coach' where uid = p_user and role = 'user';
  delete from public.coach_registration_codes where profile_id = v_code.profile_id;
  return v_code.profile_id;
end;
$$;

create function public.provision_coach_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data ? 'samaloop_coach_registration' then
    perform public.claim_coach_registration(new.id, (new.raw_app_meta_data->>'samaloop_coach_registration')::uuid);
  end if;
  return new;
end;
$$;

create trigger samaloop_coach_account_created after insert on auth.users
  for each row execute function public.provision_coach_account();

revoke all on function public.coach_profile_for_registration(text), public.issue_coach_registration_code(text,text),
  public.verify_coach_registration_code(text,text), public.claim_coach_registration(uuid,uuid),
  public.provision_coach_account() from public, anon, authenticated;
grant execute on function public.issue_coach_registration_code(text,text),
  public.verify_coach_registration_code(text,text), public.claim_coach_registration(uuid,uuid) to service_role;

notify pgrst, 'reload schema';
commit;
