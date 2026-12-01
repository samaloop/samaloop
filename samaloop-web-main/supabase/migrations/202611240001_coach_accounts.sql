begin;

create table public.coach_accounts (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.coach_invitations (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  email text not null,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz
);

alter table public.coach_accounts enable row level security;
alter table public.coach_invitations enable row level security;
revoke all on public.coach_accounts, public.coach_invitations from public, anon, authenticated;
grant select (profile_id) on public.coach_accounts to authenticated;
grant select on public.coach_accounts to service_role;
create policy coach_account_read_own on public.coach_accounts for select to authenticated
  using (auth_user_id = (select auth.uid()));
grant select, insert, update, delete on public.coach_invitations to service_role;

create function public.coach_invited_profile(p_token_hash text, p_email text)
returns uuid language sql stable security definer set search_path = '' as $$
  select i.profile_id
  from public.coach_invitations i
  join public.profiles p on p.id = i.profile_id
  where i.token_hash = p_token_hash and i.email = p_email
    and lower(btrim(p.contact->>'email')) = p_email
    and i.used_at is null and i.expires_at > now()
    and not exists (select 1 from public.coach_accounts a where a.profile_id = i.profile_id);
$$;

create function public.claim_coach_invitation(p_user uuid, p_token_hash text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_invite public.coach_invitations;
begin
  select lower(btrim(email)) into v_email from auth.users
    where id = p_user and email_confirmed_at is not null;
  select * into v_invite from public.coach_invitations
    where token_hash = p_token_hash for update;
  if v_invite.profile_id is null or v_email is distinct from v_invite.email
      or v_invite.used_at is not null or v_invite.expires_at <= now() then
    raise exception 'COACH_INVITE_INVALID' using errcode = '42501';
  end if;
  perform 1 from public.profiles where id = v_invite.profile_id
    and lower(btrim(contact->>'email')) = v_email for update;
  if not found or exists (
    select 1 from public.users where uid = p_user and coalesce(role, '') not in ('user', 'coach')
  ) then
    raise exception 'COACH_INVITE_INVALID' using errcode = '42501';
  end if;
  insert into public.coach_accounts (auth_user_id, profile_id) values (p_user, v_invite.profile_id);
  update public.users set role = 'coach' where uid = p_user and role = 'user';
  update public.coach_invitations set used_at = now() where profile_id = v_invite.profile_id;
  return v_invite.profile_id;
end;
$$;

-- Create the account and consume its invitation in the same Auth transaction.
-- Only the server may populate app_metadata on a new Auth user.
create function public.provision_coach_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data ? 'samaloop_coach_invite' then
    perform public.claim_coach_invitation(new.id, new.raw_app_meta_data->>'samaloop_coach_invite');
  end if;
  return new;
end;
$$;

create trigger samaloop_coach_account_created after insert on auth.users
  for each row execute function public.provision_coach_account();

create function public.sync_coach_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and new.email is not null then
    update public.profiles p
    set contact = (case when jsonb_typeof(p.contact) = 'object' then p.contact else '{}'::jsonb end)
      || jsonb_build_object('email', new.email),
      updated_at = now()
    where p.id = (select a.profile_id from public.coach_accounts a where a.auth_user_id = new.id);
  end if;
  return new;
end;
$$;

create trigger samaloop_coach_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.sync_coach_email();

-- Older dashboard accounts used the default 'user' role. Exclude public member
-- identities and coach contacts when recognizing these legacy staff accounts.
create function public.is_samaloop_dashboard_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.users u
    join auth.users au on au.id = u.uid
    where u.uid = auth.uid() and au.email_confirmed_at is not null
      and not exists (select 1 from public.coach_accounts a where a.auth_user_id = u.uid)
      and (
        u.role = 'admin' or (
          u.role = 'user'
          and not exists (select 1 from public.user_publik m where m.auth_user_id = u.uid)
          and not exists (
            select 1 from public.profiles p
            where lower(btrim(p.contact->>'email')) = lower(btrim(au.email))
              or lower(btrim(p.contact->>'email')) = lower(btrim(u.email))
          )
        )
      )
  );
$$;

-- Keep direct database calls subject to the coach restrictions even where the
-- legacy dashboard permits authenticated access to these tables.
create function public.block_direct_coach_mutation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('role', true) = 'authenticated'
      and exists (select 1 from public.coach_accounts where auth_user_id = auth.uid()) then
    if tg_table_name = 'coaching_registrations' and tg_op = 'INSERT' then
      raise exception 'COACH_CANNOT_BOOK' using errcode = '42501';
    end if;
    raise exception 'COACH_DIRECT_WRITE_FORBIDDEN' using errcode = '42501';
  end if;
  return null;
end;
$$;

create trigger block_coach_booking before insert on public.coaching_registrations
  for each statement execute function public.block_direct_coach_mutation();

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'profiles', 'profile_specialities', 'profile_methods', 'profile_client_types', 'profile_prices',
    'profile_other_credentials', 'genders', 'ages', 'hours', 'years', 'clients', 'client_types',
    'prices', 'methods', 'specialities', 'specialities_mobile', 'credentials', 'company', 'department',
    'info', 'leads', 'coaching_sessions', 'reviews', 'payments', 'users', 'user_publik'
  ] loop
    execute format(
      'create trigger block_direct_coach_mutation before insert or update or delete on public.%I for each statement execute function public.block_direct_coach_mutation()',
      v_table
    );
  end loop;
end;
$$;

create trigger block_direct_coach_registration_changes before update or delete on public.coaching_registrations
  for each statement execute function public.block_direct_coach_mutation();

-- Coaches upload their own photo through the portal endpoint using the service role.
create policy coach_photo_portal_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'coachs' or not exists (select profile_id from public.coach_accounts));
create policy coach_photo_portal_update on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'coachs' or not exists (select profile_id from public.coach_accounts))
  with check (bucket_id <> 'coachs' or not exists (select profile_id from public.coach_accounts));
create policy coach_photo_portal_delete on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'coachs' or not exists (select profile_id from public.coach_accounts));

create function public.coach_text_to_html(p_text text)
returns text language sql immutable set search_path = '' as $$
  select case when p_text is not null and p_text <> '' then
    '<p>' || replace(replace(replace(replace(p_text, '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), E'\n', '<br>') || '</p>'
  else '' end;
$$;

-- The profile id comes from the server's verified Auth identity. Existing
-- contact keys and translations survive partial edits.
create function public.save_coach_profile(p_user uuid, p_changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_profile public.profiles;
  v_group text;
  v_relation text;
  v_column text;
  v_values jsonb;
begin
  select p.* into v_profile from public.profiles p
    join public.coach_accounts a on a.profile_id = p.id
    join auth.users au on au.id = a.auth_user_id
    where a.auth_user_id = p_user and au.email_confirmed_at is not null
    for update of p;
  if not found then
    raise exception 'COACH_REQUIRED' using errcode = '42501';
  end if;

  if p_changes ? 'specialities' and jsonb_array_length(p_changes->'specialities') > 3 then
    raise exception 'TOO_MANY_SPECIALITIES' using errcode = '23514';
  end if;

  update public.profiles set
    name = case when p_changes ? 'name' then p_changes->>'name' else name end,
    profession = case when p_changes ? 'profession' then p_changes->>'profession' else profession end,
    photo = case when p_changes ? 'photo' then p_changes->>'photo' else photo end,
    gender = case when p_changes ? 'gender' then p_changes->>'gender' else gender end,
    age = case when p_changes ? 'age' then p_changes->>'age' else age end,
    hour = case when p_changes ? 'hour' then p_changes->>'hour' else hour end,
    year = case when p_changes ? 'year' then p_changes->>'year' else year end,
    client = case when p_changes ? 'client' then p_changes->>'client' else client end,
    price = case when p_changes ? 'prices' then p_changes->'prices'->>0 else price end,
    contact = case when p_changes ? 'contact' then
      (case when jsonb_typeof(contact) = 'object' then contact else '{}'::jsonb end) || (p_changes->'contact')
      else contact end,
    awards = case when p_changes ? 'awards' then public.coach_text_to_html(p_changes->>'awards') else awards end,
    awards_en = case when p_changes ? 'awards_en' then public.coach_text_to_html(p_changes->>'awards_en') else awards_en end,
    description = case when p_changes ? 'description' then
      (case jsonb_typeof(description)
        when 'object' then description
        when 'string' then jsonb_build_object('id', description #>> '{}', 'en', description #>> '{}')
        else '{}'::jsonb end)
      || (
        select jsonb_object_agg(key, public.coach_text_to_html(value))
        from jsonb_each_text(p_changes->'description')
      ) else description end,
    updated_at = now()
  where id = v_profile.id;

  for v_group, v_relation, v_column in
    select * from (values
      ('specialities', 'profile_specialities', 'speciality'),
      ('methods', 'profile_methods', 'method'),
      ('clientTypes', 'profile_client_types', 'client_type'),
      ('prices', 'profile_prices', 'price')
    ) as groups(group_name, relation_name, column_name)
  loop
    if p_changes ? v_group then
      v_values := p_changes->v_group;
      execute format('delete from public.%I where profile = $1', v_relation) using v_profile.id;
      execute format(
        'insert into public.%I (profile, %I) select $1, value from jsonb_array_elements_text($2)',
        v_relation, v_column
      ) using v_profile.id, v_values;
    end if;
  end loop;
end;
$$;

-- Old payments predate session creation. Show those bookings in the coach's
-- history without assigning a session date or changing historical records.
create function public.coach_session_history()
returns table (id uuid, status text, session_date timestamptz, created_at timestamptz, client_name varchar)
language sql stable security definer set search_path = '' as $$
  with owner as (
    select a.profile_id from public.coach_accounts a
    join auth.users au on au.id = a.auth_user_id
    where a.auth_user_id = auth.uid() and au.email_confirmed_at is not null
  )
  select s.id, s.status, s.session_date, s.created_at,
    case when r.coach_id is null or r.coach_id = owner.profile_id then r.name end
  from public.coaching_sessions s
  left join public.coaching_registrations r on r.id = s.registration_id
  join owner on owner.profile_id = coalesce(s.coach_id, r.coach_id)
  union all
  select r.id, 'PAID_UNSCHEDULED', null::timestamptz, r.created_at, r.name
  from public.coaching_registrations r
  join owner on owner.profile_id = r.coach_id
  where exists (select 1 from public.payments p where p.registration_id = r.id and p.status in ('PAID','SETTLED','SUCCESS'))
    and not exists (select 1 from public.coaching_sessions s where s.registration_id = r.id);
$$;

create index coaching_registrations_coach_history_idx on public.coaching_registrations (coach_id, created_at desc);
create index coaching_sessions_coach_history_idx on public.coaching_sessions (coach_id, created_at desc);
create index reviews_coach_history_idx on public.reviews (profile_id, timestamp desc);

revoke all on function public.coach_invited_profile(text,text), public.claim_coach_invitation(uuid,text),
  public.provision_coach_account(), public.sync_coach_email(), public.is_samaloop_dashboard_staff(),
  public.block_direct_coach_mutation(), public.coach_text_to_html(text), public.save_coach_profile(uuid,jsonb),
  public.coach_session_history()
  from public, anon, authenticated;

grant execute on function public.coach_invited_profile(text,text), public.claim_coach_invitation(uuid,text),
  public.save_coach_profile(uuid,jsonb) to service_role;
grant execute on function public.is_samaloop_dashboard_staff(), public.coach_session_history() to authenticated;

notify pgrst, 'reload schema';
commit;
