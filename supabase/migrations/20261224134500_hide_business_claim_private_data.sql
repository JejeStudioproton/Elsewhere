drop policy if exists "Approved business media is public" on public.business_claims;
revoke select on public.business_claims from anon, authenticated;
grant select, insert on public.business_claims to authenticated;
create or replace view public.approved_business_media as
select place_id, place_name, logo_url, facade_url, dish_photo_urls, reviewed_at
from public.business_claims
where status = 'approved';
grant select on public.approved_business_media to anon, authenticated;