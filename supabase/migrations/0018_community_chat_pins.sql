-- Persist pinned messages for private community chats.
create table if not exists public.friend_chat_pins (
  message_id uuid primary key references public.friend_chat_messages(id) on delete cascade,
  chat_id uuid not null references public.friend_chats(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint friend_chat_pins_message_chat_unique unique (chat_id, message_id)
);

create index if not exists friend_chat_pins_chat_created_idx
  on public.friend_chat_pins (chat_id, created_at desc);

alter table public.friend_chat_pins enable row level security;

drop policy if exists "Chat participants can read pins" on public.friend_chat_pins;
create policy "Chat participants can read pins"
  on public.friend_chat_pins for select to authenticated
  using (exists (
    select 1 from public.friend_chats c
    where c.id = friend_chat_pins.chat_id
      and (c.user_one = auth.uid() or c.user_two = auth.uid())
  ));

drop policy if exists "Chat participants can pin messages" on public.friend_chat_pins;
create policy "Chat participants can pin messages"
  on public.friend_chat_pins for insert to authenticated
  with check (
    pinned_by = auth.uid()
    and exists (
      select 1 from public.friend_chats c
      where c.id = friend_chat_pins.chat_id
        and (c.user_one = auth.uid() or c.user_two = auth.uid())
    )
    and exists (
      select 1 from public.friend_chat_messages m
      where m.id = friend_chat_pins.message_id
        and m.chat_id = friend_chat_pins.chat_id
    )
  );

drop policy if exists "Chat participants can unpin messages" on public.friend_chat_pins;
create policy "Chat participants can unpin messages"
  on public.friend_chat_pins for delete to authenticated
  using (exists (
    select 1 from public.friend_chats c
    where c.id = friend_chat_pins.chat_id
      and (c.user_one = auth.uid() or c.user_two = auth.uid())
  ));

grant select, insert, delete on public.friend_chat_pins to authenticated;
notify pgrst, 'reload schema';
