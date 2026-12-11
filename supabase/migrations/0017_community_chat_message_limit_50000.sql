-- Allow long-form private community chat messages.
alter table public.friend_chat_messages drop constraint if exists friend_chat_messages_body_check;
alter table public.friend_chat_messages
  add constraint friend_chat_messages_body_check
  check (char_length(trim(body)) >= 1 and char_length(trim(body)) <= 50000);
notify pgrst, 'reload schema';