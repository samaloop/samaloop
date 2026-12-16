create table public.booking_coupon_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  max_uses_per_coach integer not null check (max_uses_per_coach > 0)
);
alter table public.booking_coupon_campaigns enable row level security;
revoke all on public.booking_coupon_campaigns from public, anon, authenticated;
grant select, insert, update, delete on public.booking_coupon_campaigns to service_role;

alter table public.booking_coupons
  add column coach_scope text not null default 'all'
    check (coach_scope in ('all', 'campaign_participants', 'non_participants')),
  add column campaign_id uuid references public.booking_coupon_campaigns(id);

-- Attribute each claim to its campaign even if the coupon is edited later.
alter table public.coaching_registrations
  add column coupon_campaign_id uuid references public.booking_coupon_campaigns(id);

create index booking_coupon_campaign_usage_idx
  on public.coaching_registrations (coupon_campaign_id, coach_id)
  where coupon_campaign_id is not null;

create or replace function public.booking_coupon_price(p_user uuid, p_coach uuid, p_code text)
returns table(coupon_id uuid, original_amount numeric, discount_amount numeric, final_amount numeric)
language plpgsql security definer set search_path = '' as $$
declare
  v_coupon public.booking_coupons;
  v_fee numeric;
  v_campaign_active boolean;
  v_max_uses_per_coach integer;
begin
  select * into v_coupon from public.booking_coupons
    where code = upper(trim(p_code)) and active
      and clock_timestamp() >= starts_at and clock_timestamp() < ends_at
      and (coach_id is null or coach_id = p_coach);
  if v_coupon.id is null then
    raise exception 'COUPON_INVALID' using errcode = '23514';
  end if;

  select coalesce(consultation_fee, 150000), campaign_active into v_fee, v_campaign_active
    from public.profiles where id = p_coach and status = 'active';
  if v_fee is null or v_fee <= 0 or v_fee > 9999999999.99 then
    raise exception 'COACH_UNAVAILABLE' using errcode = '23514';
  end if;
  if (v_coupon.coach_scope = 'campaign_participants' and not v_campaign_active)
    or (v_coupon.coach_scope = 'non_participants' and v_campaign_active) then
    raise exception 'COUPON_COACH_INELIGIBLE' using errcode = '23514';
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

  if v_coupon.campaign_id is not null then
    select max_uses_per_coach into v_max_uses_per_coach
      from public.booking_coupon_campaigns where id = v_coupon.campaign_id;
    if (
      select count(*) from public.coaching_registrations r
      where r.coupon_campaign_id = v_coupon.campaign_id and r.coach_id = p_coach
    ) >= v_max_uses_per_coach then
      raise exception 'COUPON_COACH_LIMIT_REACHED' using errcode = '23514';
    end if;
  end if;

  v_fee := round(v_fee, 2);
  return query
    select v_coupon.id, v_fee, round(v_fee * v_coupon.discount_percent / 100, 2),
      v_fee - round(v_fee * v_coupon.discount_percent / 100, 2);
end;
$$;

create or replace function public.create_booking_with_coupon(
  p_actor uuid, p_coach uuid, p_details jsonb, p_code text, p_original_amount numeric,
  p_final_amount numeric, p_request_id uuid
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_booking public.coaching_registrations;
  v_coupon public.booking_coupons;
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

  select * into v_coupon from public.booking_coupons where code = v_code for no key update;
  if v_coupon.campaign_id is not null then
    -- Serialize quota checks and inserts across all coupon codes in the same campaign.
    perform 1 from public.booking_coupon_campaigns where id = v_coupon.campaign_id for no key update;
  end if;
  if v_coupon.coach_scope <> 'all' then
    -- Keep the tag stable from eligibility validation through booking creation.
    perform 1 from public.profiles where id = p_coach for share;
  end if;
  select * into v_price from public.booking_coupon_price(v_user, p_coach, v_code);
  if v_price.original_amount is distinct from p_original_amount
    or v_price.final_amount is distinct from p_final_amount then
    raise exception 'COUPON_PRICE_CHANGED' using errcode = '23514';
  end if;

  v_id := public.insert_public_booking(p_actor, p_coach, p_details);
  update public.coaching_registrations set
    coupon_id = v_price.coupon_id, coupon_code = v_code, coupon_campaign_id = v_coupon.campaign_id,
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
