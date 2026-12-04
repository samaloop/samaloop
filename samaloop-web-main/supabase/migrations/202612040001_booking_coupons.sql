create table public.booking_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,40}$'),
  discount_percent integer not null check (discount_percent between 1 and 100),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  coach_id uuid references public.profiles(id),
  max_uses integer check (max_uses > 0),
  max_uses_per_account integer not null default 1 check (max_uses_per_account > 0),
  active boolean not null default true
);
alter table public.booking_coupons enable row level security;
revoke all on public.booking_coupons from public, anon, authenticated;

alter table public.coaching_registrations
  add column coupon_id uuid references public.booking_coupons(id),
  add column coupon_code text,
  add column original_amount numeric(12,2),
  add column discount_amount numeric(12,2),
  add column final_amount numeric(12,2),
  add column coupon_request_id uuid;

create index booking_coupon_usage_idx on public.coaching_registrations(coupon_id, user_id)
  where coupon_id is not null;
create unique index booking_coupon_request_idx on public.coaching_registrations(user_id, coupon_request_id)
  where coupon_request_id is not null;

create function public.booking_coupon_price(p_user uuid, p_coach uuid, p_code text)
returns table(coupon_id uuid, original_amount numeric, discount_amount numeric, final_amount numeric)
language plpgsql security definer set search_path = '' as $$
declare
  v_coupon public.booking_coupons;
  v_fee numeric;
begin
  select * into v_coupon from public.booking_coupons
    where code = upper(trim(p_code)) and active
      and clock_timestamp() >= starts_at and clock_timestamp() < ends_at
      and (coach_id is null or coach_id = p_coach);
  if v_coupon.id is null then
    raise exception 'COUPON_INVALID' using errcode = '23514';
  end if;

  select coalesce(consultation_fee, 150000) into v_fee
    from public.profiles where id = p_coach and status = 'active';
  if v_fee is null or v_fee <= 0 or v_fee > 9999999999.99 then
    raise exception 'COACH_UNAVAILABLE' using errcode = '23514';
  end if;
  if v_coupon.max_uses is not null and (
    select count(*) from public.coaching_registrations r where r.coupon_id = v_coupon.id
  ) >= v_coupon.max_uses then
    raise exception 'COUPON_EXHAUSTED' using errcode = '23514';
  end if;
  if (
    select count(*) from public.coaching_registrations r where r.coupon_id = v_coupon.id and r.user_id = p_user
  ) >= v_coupon.max_uses_per_account then
    raise exception 'COUPON_ALREADY_USED' using errcode = '23514';
  end if;

  v_fee := round(v_fee, 2);
  return query
    select v_coupon.id, v_fee, round(v_fee * v_coupon.discount_percent / 100, 2),
      v_fee - round(v_fee * v_coupon.discount_percent / 100, 2);
end;
$$;
revoke all on function public.booking_coupon_price(uuid, uuid, text) from public, anon, authenticated;

create function public.quote_booking_coupon(p_coach uuid, p_code text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_price record;
begin
  select u.id into v_user from public.users u join auth.users a on a.id = u.uid
    where u.uid = auth.uid() and a.email_confirmed_at is not null;
  if v_user is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  select * into v_price from public.booking_coupon_price(v_user, p_coach, p_code);
  return jsonb_build_object('originalAmount', v_price.original_amount,
    'discountAmount', v_price.discount_amount, 'finalAmount', v_price.final_amount);
end;
$$;
revoke all on function public.quote_booking_coupon(uuid, text) from public, anon, authenticated;
grant execute on function public.quote_booking_coupon(uuid, text) to authenticated;

create function public.insert_public_booking(p_actor uuid, p_coach uuid, p_details jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_profile public.user_publik; v_user public.users; v_email text; v_id uuid;
begin
  select email into v_email from auth.users where id = p_actor and email_confirmed_at is not null;
  if v_email is null then raise exception 'AUTH_REQUIRED' using errcode='42501'; end if;
  if exists (select 1 from public.coach_accounts where auth_user_id = p_actor) then
    raise exception 'COACH_CANNOT_BOOK' using errcode = '42501';
  end if;
  select * into v_profile from public.user_publik where auth_user_id=p_actor;
  if v_profile.id is null or length(trim(v_profile.nama_lengkap))<2
    or coalesce(v_profile.nomor_telpon,'') !~ '^\+[1-9][0-9]{7,14}$'
    or coalesce(length(trim(v_profile.alamat_domisili)),0)=0 then
    raise exception 'PROFILE_INCOMPLETE' using errcode='23514';
  end if;
  select * into v_user from public.users where uid=p_actor;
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
revoke all on function public.insert_public_booking(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public.create_public_booking(p_coach uuid, p_details jsonb) returns uuid
language sql security definer set search_path = '' as $$
  select public.insert_public_booking(auth.uid(), p_coach, p_details);
$$;

create function public.create_booking_with_coupon(
  p_actor uuid, p_coach uuid, p_details jsonb, p_code text, p_original_amount numeric,
  p_final_amount numeric, p_request_id uuid
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_booking public.coaching_registrations;
  v_price record;
  v_code text := upper(trim(p_code));
  v_id uuid;
begin
  if p_request_id is null then
    raise exception 'INVALID_BOOKING' using errcode = '23514';
  end if;
  -- Serialize retries from the same account and prevent a coupon from overselling.
  select u.id into v_user from public.users u join auth.users a on a.id = u.uid
    where u.uid = p_actor and a.email_confirmed_at is not null for no key update of u;
  if v_user is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_booking from public.coaching_registrations
    where user_id = v_user and coupon_request_id = p_request_id;
  if found then
    if v_booking.coach_id is distinct from p_coach or v_booking.coupon_code is distinct from v_code
      or v_booking.original_amount is distinct from p_original_amount
      or v_booking.final_amount is distinct from p_final_amount then
      raise exception 'INVALID_BOOKING' using errcode = '23514';
    end if;
    return jsonb_build_object('id', v_booking.id, 'amount', v_booking.final_amount, 'created', false);
  end if;

  perform 1 from public.booking_coupons where code = v_code for no key update;
  select * into v_price from public.booking_coupon_price(v_user, p_coach, v_code);
  if v_price.original_amount is distinct from p_original_amount
    or v_price.final_amount is distinct from p_final_amount then
    raise exception 'COUPON_PRICE_CHANGED' using errcode = '23514';
  end if;

  v_id := public.insert_public_booking(p_actor, p_coach, p_details);
  update public.coaching_registrations set
    coupon_id = v_price.coupon_id, coupon_code = v_code,
    original_amount = v_price.original_amount, discount_amount = v_price.discount_amount,
    final_amount = v_price.final_amount, coupon_request_id = p_request_id
    where id = v_id;

  -- The existing payment trigger provisions the session and marks the booking SUCCESS.
  if v_price.final_amount = 0 then
    insert into public.payments (registration_id, user_id, external_id, amount, status, payment_method, paid_at)
      values (v_id, v_user, v_id::text, 0, 'SUCCESS', 'COUPON', now());
  end if;

  return jsonb_build_object('id', v_id, 'amount', v_price.final_amount, 'created', true);
end;
$$;
revoke all on function public.create_booking_with_coupon(uuid, uuid, jsonb, text, numeric, numeric, uuid) from public, anon, authenticated;
grant execute on function public.create_booking_with_coupon(uuid, uuid, jsonb, text, numeric, numeric, uuid) to service_role;
