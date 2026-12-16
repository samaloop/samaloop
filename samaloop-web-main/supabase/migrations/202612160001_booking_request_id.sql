alter table public.coaching_registrations add column booking_request_id uuid;

create unique index booking_request_idx on public.coaching_registrations (user_id, booking_request_id)
  where booking_request_id is not null;

create function public.create_public_booking(p_coach uuid, p_details jsonb, p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_user uuid;
  v_booking public.coaching_registrations;
  v_id uuid;
begin
  if p_request_id is null then raise exception 'INVALID_BOOKING' using errcode = '23514'; end if;

  select u.id into v_user from public.users u join auth.users a on a.id = u.uid
    where u.uid = v_actor and a.email_confirmed_at is not null for no key update of u;

  select * into v_booking from public.coaching_registrations
    where user_id = v_user and booking_request_id = p_request_id;
  if found then
    if v_booking.coach_id is distinct from p_coach then
      raise exception 'INVALID_BOOKING' using errcode = '23514';
    end if;
    return jsonb_build_object('id', v_booking.id, 'created', false);
  end if;

  v_id := public.insert_public_booking(v_actor, p_coach, p_details);
  update public.coaching_registrations set booking_request_id = p_request_id where id = v_id;
  return jsonb_build_object('id', v_id, 'created', true);
end;
$$;

revoke all on function public.create_public_booking(uuid, jsonb, uuid) from public, anon;
grant execute on function public.create_public_booking(uuid, jsonb, uuid) to authenticated;
