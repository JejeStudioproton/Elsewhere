insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('elsewhere-ai-attachments','elsewhere-ai-attachments',false,26214400,array['image/jpeg','image/png','image/webp','image/gif','image/heic','video/mp4','video/quicktime','video/webm','application/pdf','text/plain','text/csv','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict(id) do update set public=false,file_size_limit=26214400,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Users upload their own AI attachments" on storage.objects;
create policy "Users upload their own AI attachments" on storage.objects for insert to authenticated with check(bucket_id='elsewhere-ai-attachments' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users read their own AI attachments" on storage.objects;
create policy "Users read their own AI attachments" on storage.objects for select to authenticated using(bucket_id='elsewhere-ai-attachments' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users delete their own AI attachments" on storage.objects;
create policy "Users delete their own AI attachments" on storage.objects for delete to authenticated using(bucket_id='elsewhere-ai-attachments' and (storage.foldername(name))[1]=auth.uid()::text);