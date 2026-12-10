-- Keep a friend chat bound to the two users who created it.
-- RLS checks that a user is a participant, but without this trigger a participant
-- could rewrite the other participant while still satisfying the policy.
create or replace function public.prevent_friend_chat_identity_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_one is distinct from old.user_one
     or new.user_two is distinct from old.user_two then
    raise exception 'Friend chat participants cannot be changed'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists friend_chat_identity_guard on public.friend_chats;
create trigger friend_chat_identity_guard
before update on public.friend_chats
for each row
execute function public.prevent_friend_chat_identity_change();

notify pgrst, 'reload schema';
