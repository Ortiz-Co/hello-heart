
ALTER TABLE public.inventory_items ADD COLUMN image_path text;

CREATE POLICY "Admins manage inventory images" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'inventory-images' AND public.is_admin())
  WITH CHECK (bucket_id = 'inventory-images' AND public.is_admin());

CREATE POLICY "Clients view own inventory images" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'inventory-images' AND (storage.foldername(name))[1] = public.current_client_id()::text);

CREATE POLICY "Admins manage event documents files" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'event-documents' AND public.is_admin())
  WITH CHECK (bucket_id = 'event-documents' AND public.is_admin());

CREATE POLICY "Clients download own event documents" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'event-documents'
    AND EXISTS (
      SELECT 1 FROM public.events e
      WHERE e.id::text = (storage.foldername(name))[1]
        AND e.client_id = public.current_client_id()
    )
  );
