-- Public registration profiles. Legacy rows remain unlinked and inaccessible to clients.
alter table public.user_publik
  add column auth_user_id uuid unique references auth.users(id) on delete cascade,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now(),
  add column terms_accepted_at timestamptz,
  add column terms_version text,
  add column privacy_notice_version text;

create unique index users_uid_unique on public.users(uid);

alter table public.user_publik enable row level security;
revoke all on public.user_publik from anon, authenticated;
grant select on public.user_publik to authenticated;
grant update (nama_lengkap, nomor_telpon, jenis_kelamin, alamat_domisili, peran_saat_ini, organisasi_perusahaan) on public.user_publik to authenticated;
create policy public_profile_read_own on public.user_publik for select to authenticated
  using ((select auth.uid()) = auth_user_id);
create policy public_profile_update_own on public.user_publik for update to authenticated
  using ((select auth.uid()) = auth_user_id) with check ((select auth.uid()) = auth_user_id);

-- The booking identity table also contains personal data and privileged roles.
-- Only server-side provisioning may insert or change roles.
alter table public.users enable row level security;
drop policy if exists "Enable read access for all users" on public.users;
revoke all on public.users from anon, authenticated;
grant select on public.users to authenticated;
create policy application_user_read_own on public.users for select to authenticated
  using ((select auth.uid()) = uid);

create function public.touch_public_account() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
create trigger public_account_updated before update on public.user_publik
for each row execute function public.touch_public_account();

-- Auth metadata is untrusted: it never determines authorization or privileged roles.
-- Only registrations explicitly marked as public accounts are provisioned here.
create function public.provision_public_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data->>'account_kind' = 'public' then
    if coalesce(length(trim(new.raw_user_meta_data->>'full_name')), 0) < 2
       or length(trim(new.raw_user_meta_data->>'full_name')) > 150
       or new.raw_user_meta_data->>'terms_version' is distinct from '2026-11-03'
       or new.raw_user_meta_data->>'privacy_notice_version' is distinct from '2026-11-03'
       or new.raw_user_meta_data->>'terms_accepted' is distinct from 'true'
       or new.raw_user_meta_data->>'adult_confirmed' is distinct from 'true' then
      raise exception 'Public account registration requires a name and policy acknowledgment';
    end if;
    insert into public.user_publik (auth_user_id, nama_lengkap, terms_accepted_at, terms_version, privacy_notice_version)
    values (new.id, trim(new.raw_user_meta_data->>'full_name'), now(), '2026-11-03', '2026-11-03');
    insert into public.users (uid, name, email, role)
    values (new.id, trim(new.raw_user_meta_data->>'full_name'), new.email, 'user');
  end if;
  return new;
end;
$$;
revoke all on function public.provision_public_account() from public, anon, authenticated;
revoke all on function public.touch_public_account() from public, anon, authenticated;
create trigger samaloop_public_account_created after insert on auth.users
for each row execute function public.provision_public_account();
