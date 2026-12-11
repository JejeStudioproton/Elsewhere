-- Let users delete only their own private chat messages, and only inside chats they participate in.
alter table public.friend_chat_messages enable row level security;
drop policy if exists "Users can delete their own chat messages" on public.friend_chat_messages;
create policy "Users can delete their own chat messages"
  on public.friend_chat_messages for delete to authenticated
  using (sender_id = auth.uid() and exists (
    select 1 from public.friend_chats c
    where c.id = friend_chat_messages.chat_id
      and (c.user_one = auth.uid() or c.user_two = auth.uid())
  ));
grant delete on public.friend_chat_messages to authenticated;
notify pgrst, 'reload schema';
