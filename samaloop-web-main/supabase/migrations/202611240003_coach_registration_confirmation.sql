begin;

drop trigger if exists samaloop_coach_account_created on auth.users;

-- Supabase Auth can confirm the email after inserting the user in the same transaction.
create trigger samaloop_coach_account_created after insert on auth.users
  for each row when (new.email_confirmed_at is not null)
  execute function public.provision_coach_account();

create trigger samaloop_coach_account_confirmed after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.provision_coach_account();

commit;
