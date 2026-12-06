/*
# Create private crop photo storage bucket

1. Storage
- New private bucket `crop-photos` for farmer crop photos.
- Photos are stored under per-user folders: <auth.uid()>/<filename>.

2. Security (storage.objects RLS policies)
- Authenticated users can upload only into their own folder.
- Owners can read/update/delete their own photos.
- Approved experts can view all uploaded photos (needed for reviewing reports).
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('crop-photos', 'crop-photos', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "farmers_upload_own_photo" ON storage.objects;
CREATE POLICY "farmers_upload_own_photo" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'crop-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "owners_read_own_photo" ON storage.objects;
CREATE POLICY "owners_read_own_photo" ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'crop-photos'
  AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'expert' AND p.expert_status = 'approved')
  )
);

DROP POLICY IF EXISTS "owners_update_own_photo" ON storage.objects;
CREATE POLICY "owners_update_own_photo" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'crop-photos' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'crop-photos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "owners_delete_own_photo" ON storage.objects;
CREATE POLICY "owners_delete_own_photo" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'crop-photos' AND (storage.foldername(name))[1] = auth.uid()::text);
