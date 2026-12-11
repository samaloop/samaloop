-- Existing reviews remain anonymous. Only the chosen display name is public.
alter table public.reviews add column reviewer_name text;
grant select (reviewer_name) on public.reviews to anon, authenticated;

create function public.complete_public_session(
  p_session uuid,
  p_review text,
  p_confirmed boolean,
  p_anonymous boolean
) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_session public.coaching_sessions;
  v_registration public.coaching_registrations;
  v_review integer;
begin
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  if p_confirmed is distinct from true or coalesce(length(trim(p_review)), 0) not between 10 and 2000 then
    raise exception 'INVALID_REVIEW' using errcode = '23514';
  end if;

  select s.* into v_session
  from public.coaching_sessions s
  join public.coaching_registrations r on r.id = s.registration_id
  join public.users u on u.id = r.user_id
  where s.id = p_session and u.uid = auth.uid()
  for update of s;
  if v_session.id is null then
    raise exception 'SESSION_NOT_FOUND' using errcode = '42501';
  end if;
  if v_session.status = 'COMPLETED' then
    select review_id into v_review from public.reviews where session_id = p_session;
    return v_review;
  end if;
  if v_session.status <> 'WAITING_SCHEDULE' then
    raise exception 'SESSION_NOT_ACTIVE' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.payments where registration_id = v_session.registration_id and status in ('PAID', 'SETTLED', 'SUCCESS')
  ) then
    raise exception 'PAYMENT_REQUIRED' using errcode = '23514';
  end if;
  if v_session.session_date is not null and v_session.session_date > now() then
    raise exception 'SESSION_NOT_STARTED' using errcode = '23514';
  end if;

  select * into v_registration from public.coaching_registrations where id = v_session.registration_id;
  insert into public.reviews (session_id, user_id, profile_id, description, reviewer_name)
  values (
    p_session, v_registration.user_id, v_registration.coach_id, trim(p_review),
    case when p_anonymous is false then nullif(trim(v_registration.name), '') end
  )
  returning review_id into v_review;
  update public.coaching_sessions set status = 'COMPLETED', completed_at = now() where id = p_session;
  return v_review;
end;
$$;

revoke all on function public.complete_public_session(uuid, integer, text) from public, anon, authenticated;
revoke all on function public.complete_public_session(uuid, text, boolean, boolean) from public, anon;
grant execute on function public.complete_public_session(uuid, text, boolean, boolean) to authenticated;
