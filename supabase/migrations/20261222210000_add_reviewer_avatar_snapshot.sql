alter table public.place_reviews add column if not exists reviewer_avatar_url text;
alter table public.place_reviews add constraint place_reviews_avatar_url_length check (reviewer_avatar_url is null or char_length(reviewer_avatar_url) <= 2048);
