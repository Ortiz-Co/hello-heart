ALTER TABLE public.events ADD COLUMN archived boolean NOT NULL DEFAULT false, ADD COLUMN warehouse_delivery_date date;
CREATE INDEX events_client_archived_idx ON public.events(client_id,archived);
CREATE TABLE public.event_invoices (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,name text NOT NULL,file_path text NOT NULL UNIQUE,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX event_invoices_event_id_idx ON public.event_invoices(event_id);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.event_invoices TO authenticated;
GRANT ALL ON public.event_invoices TO service_role;
ALTER TABLE public.event_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage company invoices" ON public.event_invoices FOR ALL TO authenticated USING (event_id IN (SELECT id FROM public.events WHERE client_id IN (SELECT public.admin_client_ids()))) WITH CHECK (event_id IN (SELECT id FROM public.events WHERE client_id IN (SELECT public.admin_client_ids())));
CREATE POLICY "Admins manage private invoice files" ON storage.objects FOR ALL TO authenticated USING (bucket_id='event-invoices' AND (storage.foldername(name))[1] IN (SELECT id::text FROM public.events WHERE client_id IN (SELECT public.admin_client_ids()))) WITH CHECK (bucket_id='event-invoices' AND (storage.foldername(name))[1] IN (SELECT id::text FROM public.events WHERE client_id IN (SELECT public.admin_client_ids())));
DO $migration$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.shop_catalog(uuid)'::regprocedure) INTO definition;
 definition := replace(definition,'''delivery_date'', e.delivery_date','''delivery_date'', e.delivery_date, ''warehouse_delivery_date'', e.warehouse_delivery_date');
 definition := replace(definition,'WHERE e.client_id = c.id AND coalesce','WHERE e.client_id = c.id AND NOT e.archived AND coalesce'); EXECUTE definition;
 SELECT pg_get_functiondef('public.shop_event(uuid)'::regprocedure) INTO definition;
 definition := replace(definition,'''delivery_date'', e.delivery_date','''delivery_date'', e.delivery_date, ''warehouse_delivery_date'', e.warehouse_delivery_date');
 definition := replace(definition,'WHERE e.id = p_event_id AND coalesce','WHERE e.id = p_event_id AND NOT e.archived AND coalesce'); EXECUTE definition;
 SELECT pg_get_functiondef('public.create_order_checked(uuid,uuid,uuid,text,text,jsonb,uuid,text)'::regprocedure) INTO definition;
 definition := replace(definition,'IF NOT FOUND THEN', 'IF NOT FOUND OR _event.archived THEN');
 -- Only the first event check uses the archive flag; restore the member and product checks.
 definition := replace(definition,'SELECT * INTO _member FROM public.team_members WHERE id = p_team_member_id AND client_id = _cid AND active;' || chr(10) || '  IF NOT FOUND OR _event.archived THEN','SELECT * INTO _member FROM public.team_members WHERE id = p_team_member_id AND client_id = _cid AND active;' || chr(10) || '  IF NOT FOUND THEN');
 definition := replace(definition,'SELECT * INTO _item FROM public.inventory_items WHERE id = _line.item_id AND client_id = _cid AND active FOR UPDATE;' || chr(10) || '    IF NOT FOUND OR _event.archived THEN','SELECT * INTO _item FROM public.inventory_items WHERE id = _line.item_id AND client_id = _cid AND active FOR UPDATE;' || chr(10) || '    IF NOT FOUND THEN'); EXECUTE definition;
END $migration$;