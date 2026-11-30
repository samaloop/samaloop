-- Existing guest registrations stay unclaimed until an admin verifies ownership.
alter table public.coaching_registrations add column terms_accepted_at timestamptz;
alter table public.coaching_sessions
  alter column status set default 'WAITING_SCHEDULE',
  add column completed_at timestamptz,
  add column cancelled_at timestamptz,
  add column cancellation_reason text,
  add constraint coaching_session_status check (status in ('WAITING_SCHEDULE','COMPLETED','CANCELLED'));
create unique index coaching_session_registration_unique on public.coaching_sessions(registration_id);
alter table public.reviews add column session_id uuid unique references public.coaching_sessions(id),
  add constraint review_rating_range check (score between 1 and 5);

alter table public.coaching_registrations enable row level security;
alter table public.payments enable row level security;
alter table public.coaching_sessions enable row level security;
alter table public.reviews enable row level security;
revoke all on public.coaching_registrations, public.payments, public.coaching_sessions, public.reviews from anon, authenticated;
grant select on public.coaching_registrations, public.payments, public.coaching_sessions to authenticated;
grant select (review_id, profile_id, description, score, timestamp, session_id) on public.reviews to anon, authenticated;
create policy registration_owner_read on public.coaching_registrations for select to authenticated
  using (user_id in (select id from public.users where uid = (select auth.uid())));
create policy payment_owner_read on public.payments for select to authenticated
  using (exists (select 1 from public.coaching_registrations r join public.users u on u.id=r.user_id
    where r.id=registration_id and u.uid=(select auth.uid())));
create policy session_owner_read on public.coaching_sessions for select to authenticated
  using (exists (select 1 from public.coaching_registrations r join public.users u on u.id=r.user_id
    where r.id=registration_id and u.uid=(select auth.uid())));
create policy review_public_read on public.reviews for select to anon, authenticated using (true);
create index registration_user_created_idx on public.coaching_registrations(user_id, created_at desc);
create index payment_registration_idx on public.payments(registration_id);

-- The only client booking write path: ownership, verified email, profile snapshot,
-- and coach fee are resolved in the database, never accepted from a browser.
create function public.create_public_booking(p_coach uuid, p_details jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_profile public.user_publik; v_user public.users; v_email text; v_id uuid;
begin
  select email into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select * into v_profile from public.user_publik where auth_user_id=auth.uid();
  if v_profile.id is null or length(trim(v_profile.nama_lengkap))<2
    or coalesce(v_profile.nomor_telpon,'') !~ '^\+[1-9][0-9]{7,14}$'
    or coalesce(length(trim(v_profile.alamat_domisili)),0)=0 then
    raise exception 'PROFILE_INCOMPLETE' using errcode='23514';
  end if;
  select * into v_user from public.users where uid=auth.uid();
  if v_user.id is null then raise exception 'ACCOUNT_NOT_LINKED' using errcode='23514'; end if;
  if not exists(select 1 from public.profiles where id=p_coach and status='active') then
    raise exception 'COACH_UNAVAILABLE' using errcode='23514'; end if;
  if coalesce(length(trim(p_details->>'coaching_goal')),0) not between 1 and 5000
    or coalesce(length(trim(p_details->>'expected_result')),0) not between 1 and 5000
    or jsonb_typeof(p_details->'focus_areas') is distinct from 'array'
    or jsonb_array_length(p_details->'focus_areas') not between 1 and 6
    or p_details->>'ethics_agreement' is distinct from 'true'
    or p_details->>'consistency_agreement' is distinct from 'true'
    or p_details->>'terms_conditions' is distinct from 'true'
    or coalesce(p_details->>'language_preference','') not in ('Bahasa Indonesia','English','Bilingual')
    or coalesce(p_details->>'session_format','') not in ('Online','Offline','Hybrid')
    or coalesce(p_details->>'session_frequency','') not in ('Weekly','Bi-weekly','Monthly')
    or coalesce(p_details->>'readiness_to_start','') not in ('Immediately','Within 1 month','Planning for future') then
    raise exception 'INVALID_BOOKING' using errcode='23514'; end if;
  if exists (select 1 from jsonb_array_elements_text(p_details->'focus_areas') f(value)
    where value not in ('Leadership','Career Transition','Personal Growth','Wellbeing','Business Development','Team / Organizational')) then
    raise exception 'INVALID_BOOKING' using errcode='23514'; end if;
  insert into public.coaching_registrations(user_id,coach_id,name,email,phone_number,domicile,position,organization,
    coaching_goal,focus_areas,expected_result,language_preference,session_format,session_frequency,readiness_to_start,
    ethics_agreement,consistency_agreement,terms_accepted_at,payment_status)
  values(v_user.id,p_coach,v_profile.nama_lengkap,v_email,v_profile.nomor_telpon,v_profile.alamat_domisili,
    v_profile.peran_saat_ini,v_profile.organisasi_perusahaan,p_details->>'coaching_goal',
    array(select jsonb_array_elements_text(p_details->'focus_areas')),p_details->>'expected_result',
    p_details->>'language_preference',p_details->>'session_format',p_details->>'session_frequency',
    p_details->>'readiness_to_start',true,true,now(),'PENDING') returning id into v_id;
  return v_id;
end; $$;
revoke all on function public.create_public_booking(uuid,jsonb) from public,anon;
grant execute on function public.create_public_booking(uuid,jsonb) to authenticated;

-- All verified payment-provider writes use the same, idempotent lifecycle.
create function public.session_after_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('PAID','SETTLED','SUCCESS') and new.registration_id is not null then
    insert into public.coaching_sessions(registration_id,user_id,coach_id,payment_id,status)
    select r.id,r.user_id,r.coach_id,new.id,'WAITING_SCHEDULE'
    from public.coaching_registrations r where r.id=new.registration_id
    on conflict (registration_id) do nothing;
    update public.coaching_registrations set payment_status='SUCCESS' where id=new.registration_id;
  end if;
  return new;
end; $$;
revoke all on function public.session_after_payment() from public,anon,authenticated;
create trigger create_session_on_paid after insert or update of status on public.payments
  for each row execute function public.session_after_payment();

-- Keep derived identities aligned when an admin explicitly claims a legacy booking.
create function public.sync_booking_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.payments set user_id=new.user_id where registration_id=new.id;
  update public.coaching_sessions set user_id=new.user_id where registration_id=new.id;
  return new;
end; $$;
revoke all on function public.sync_booking_owner() from public,anon,authenticated;
create trigger booking_owner_changed after update of user_id on public.coaching_registrations
  for each row when (old.user_id is distinct from new.user_id) execute function public.sync_booking_owner();

create function public.session_lifecycle_timestamps() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status='CANCELLED' and (tg_op='INSERT' or old.status is distinct from new.status) then
    new.cancelled_at=coalesce(new.cancelled_at,now());
  end if;
  if new.status='COMPLETED' and (tg_op='INSERT' or old.status is distinct from new.status) then
    new.completed_at=coalesce(new.completed_at,now());
  end if;
  return new;
end; $$;
revoke all on function public.session_lifecycle_timestamps() from public,anon,authenticated;
create trigger session_timestamps before insert or update of status on public.coaching_sessions
  for each row execute function public.session_lifecycle_timestamps();

-- Row lock + unique review relation make completion and review atomic/idempotent.
create function public.complete_public_session(p_session uuid,p_score integer,p_review text) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_session public.coaching_sessions; v_registration public.coaching_registrations; v_review integer;
begin
  if not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  select s.* into v_session from public.coaching_sessions s
    join public.coaching_registrations r on r.id=s.registration_id
    join public.users u on u.id=r.user_id where s.id=p_session and u.uid=auth.uid() for update of s;
  if v_session.id is null then raise exception 'SESSION_NOT_FOUND' using errcode='42501'; end if;
  if v_session.status='COMPLETED' then
    select review_id into v_review from public.reviews where session_id=p_session;
    return v_review;
  end if;
  if v_session.status<>'WAITING_SCHEDULE' then raise exception 'SESSION_NOT_ACTIVE' using errcode='23514'; end if;
  if p_score is null or p_score not between 1 and 5 or coalesce(length(trim(p_review)),0) not between 10 and 2000 then
    raise exception 'INVALID_REVIEW' using errcode='23514'; end if;
  if not exists(select 1 from public.payments where registration_id=v_session.registration_id and status in ('PAID','SETTLED','SUCCESS')) then
    raise exception 'PAYMENT_REQUIRED' using errcode='23514'; end if;
  select * into v_registration from public.coaching_registrations where id=v_session.registration_id;
  if v_session.session_date is not null and v_session.session_date>now() then
    raise exception 'SESSION_NOT_STARTED' using errcode='23514'; end if;
  insert into public.reviews(session_id,user_id,profile_id,score,description)
    values(p_session,v_registration.user_id,v_registration.coach_id,p_score,trim(p_review)) returning review_id into v_review;
  update public.coaching_sessions set status='COMPLETED',completed_at=now() where id=p_session;
  return v_review;
end; $$;
revoke all on function public.complete_public_session(uuid,integer,text) from public,anon;
grant execute on function public.complete_public_session(uuid,integer,text) to authenticated;

-- Verified legacy accounts may create their missing profile by saving their own details.
-- Do not invent historical policy-acceptance timestamps or overwrite account roles.
create function public.save_public_profile(p_profile jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  select email into v_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
  if v_email is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if coalesce(length(trim(p_profile->>'nama_lengkap')),0) not between 2 and 150
    or coalesce(length(p_profile->>'nomor_telpon'),0)>30
    or (coalesce(p_profile->>'nomor_telpon','')<>'' and p_profile->>'nomor_telpon' !~ '^\+[1-9][0-9]{7,14}$')
    or coalesce(length(p_profile->>'jenis_kelamin'),0)>30
    or coalesce(length(p_profile->>'alamat_domisili'),0)>500
    or coalesce(length(p_profile->>'peran_saat_ini'),0)>150
    or coalesce(length(p_profile->>'organisasi_perusahaan'),0)>150 then
    raise exception 'INVALID_PROFILE' using errcode='23514'; end if;
  insert into public.user_publik(auth_user_id,nama_lengkap,nomor_telpon,jenis_kelamin,alamat_domisili,peran_saat_ini,organisasi_perusahaan)
  values(auth.uid(),trim(p_profile->>'nama_lengkap'),p_profile->>'nomor_telpon',p_profile->>'jenis_kelamin',
    p_profile->>'alamat_domisili',p_profile->>'peran_saat_ini',p_profile->>'organisasi_perusahaan')
  on conflict(auth_user_id) do update set nama_lengkap=excluded.nama_lengkap,nomor_telpon=excluded.nomor_telpon,
    jenis_kelamin=excluded.jenis_kelamin,alamat_domisili=excluded.alamat_domisili,
    peran_saat_ini=excluded.peran_saat_ini,organisasi_perusahaan=excluded.organisasi_perusahaan;
  insert into public.users(uid,name,email,role) values(auth.uid(),trim(p_profile->>'nama_lengkap'),v_email,'user')
    on conflict(uid) do nothing;
end; $$;
revoke all on function public.save_public_profile(jsonb) from public,anon;
grant execute on function public.save_public_profile(jsonb) to authenticated;
