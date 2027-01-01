-- Review only. Demo project cuykkaxdcwovjcrvjlna. Verify target independently.
BEGIN;
SET LOCAL search_path = '';
-- Provision via Storage Dashboard/API first. Never write Storage metadata directly.
DO $bucket$
BEGIN
  IF NOT EXISTS (
    SELECT FROM storage.buckets WHERE id = 'product-images' AND name = 'product-images'
      AND public IS TRUE AND file_size_limit = 5242880
      AND allowed_mime_types @> ARRAY['image/jpeg','image/png','image/webp','image/avif']::text[]
      AND cardinality(allowed_mime_types) = 4
  ) THEN RAISE EXCEPTION 'Missing or incompatible demo image bucket'; END IF;
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_class WHERE oid = 'storage.objects'::regclass AND relrowsecurity)
    OR EXISTS (SELECT FROM pg_catalog.pg_policies WHERE schemaname = 'storage' AND tablename = 'objects')
  THEN RAISE EXCEPTION 'Verify Storage RLS and existing policies before continuing'; END IF;
END $bucket$;

CREATE POLICY "Store admins read product images"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'product-images'
    AND EXISTS (
      SELECT 1
      FROM public.admin_users
      WHERE admin_users.user_id = auth.uid()
    )
  );

CREATE POLICY "Store admins upload product images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-images' AND
    EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

CREATE POLICY "Store admins update product images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'product-images' AND
    EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  )
  WITH CHECK (
    bucket_id = 'product-images' AND
    EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

CREATE POLICY "Store admins delete product images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'product-images' AND
    EXISTS (SELECT 1 FROM public.admin_users WHERE admin_users.user_id = auth.uid())
  );

COMMIT;
