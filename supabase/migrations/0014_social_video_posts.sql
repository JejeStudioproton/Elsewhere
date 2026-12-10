-- Enable short social videos in the existing private social-posts bucket.
-- Existing image posts and privacy policies remain unchanged.
UPDATE storage.buckets
SET file_size_limit = 104857600,
    allowed_mime_types = ARRAY[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'video/mp4', 'video/quicktime', 'video/webm'
    ]::text[]
WHERE id = 'social-posts';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'social-posts') THEN
    RAISE EXCEPTION 'Required storage bucket social-posts does not exist';
  END IF;
END;
$$;
