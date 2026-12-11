-- Allow long-form community posts while retaining a generous abuse-prevention ceiling.
alter table public.social_posts drop constraint if exists social_posts_caption_check;
alter table public.social_posts
  add constraint social_posts_caption_check check (char_length(caption) <= 50000);
notify pgrst, 'reload schema';
