begin;

alter table public.profiles add column campaign_active boolean not null default false;

create or replace function public.save_coach_profile(p_user uuid, p_changes jsonb)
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

  if p_changes ? 'campaignActive' and jsonb_typeof(p_changes->'campaignActive') is distinct from 'boolean' then
    raise exception 'INVALID_COACH_PROFILE' using errcode = '22023';
  end if;

  update public.profiles set
    campaign_active = case when p_changes ? 'campaignActive' then (p_changes->>'campaignActive')::boolean else campaign_active end,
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

notify pgrst, 'reload schema';
commit;
