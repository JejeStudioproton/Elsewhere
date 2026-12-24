revoke all on public.business_claims from anon;
grant select, insert on public.business_claims to authenticated;
revoke insert on public.place_review_photos from anon;
grant select on public.place_review_photos to anon;
grant select, insert on public.place_review_photos to authenticated;