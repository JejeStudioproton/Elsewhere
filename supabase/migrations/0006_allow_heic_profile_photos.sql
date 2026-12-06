-- Allow photos selected from iOS/iPadOS Photos, which commonly use HEIC/HEIF.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif'
]
where id = 'avatars';
