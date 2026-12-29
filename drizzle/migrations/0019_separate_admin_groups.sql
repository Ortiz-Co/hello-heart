CREATE TABLE public.admin_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text UNIQUE CHECK (code ~ '^[0-9]{4}$'),
  code_changed_at timestamptz,
  events_email text,
  desk_email text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.admin_groups TO authenticated;
GRANT UPDATE (events_email) ON public.admin_groups TO authenticated;
GRANT ALL ON public.admin_groups TO service_role;
ALTER TABLE public.admin_groups ENABLE ROW LEVEL SECURITY;

INSERT INTO public.admin_groups (id, name, code, events_email, desk_email) VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Hello Heart',
    (SELECT code FROM public.admin_access_code LIMIT 1),
    (SELECT events_email FROM public.app_settings LIMIT 1),
    'admin-desk@events.ortizandco.com'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'Hello Heart CR', NULL, NULL, 'admin-desk-cr@events.ortizandco.com');

ALTER TABLE public.user_roles ADD COLUMN group_id uuid NOT NULL DEFAULT 'aaaaaaaa-0000-4000-8000-000000000001' REFERENCES public.admin_groups(id);
ALTER TABLE public.clients ADD COLUMN group_id uuid NOT NULL DEFAULT 'aaaaaaaa-0000-4000-8000-000000000001' REFERENCES public.admin_groups(id);
ALTER TABLE public.staff_invites ADD COLUMN group_id uuid NOT NULL DEFAULT 'aaaaaaaa-0000-4000-8000-000000000001' REFERENCES public.admin_groups(id);
CREATE INDEX user_roles_group_id_idx ON public.user_roles (group_id);
CREATE INDEX clients_group_id_idx ON public.clients (group_id);
CREATE INDEX staff_invites_group_id_idx ON public.staff_invites (group_id);

CREATE FUNCTION public.current_admin_group() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT group_id FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin' LIMIT 1
$$;
CREATE FUNCTION public.admin_client_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT c.id FROM public.clients c WHERE c.group_id = public.current_admin_group()
$$;
REVOKE EXECUTE ON FUNCTION public.current_admin_group() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.admin_client_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.current_admin_group() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_client_ids() TO authenticated, service_role;

ALTER TABLE public.staff_invites ALTER COLUMN group_id SET DEFAULT public.current_admin_group();
ALTER TABLE public.clients ALTER COLUMN group_id SET DEFAULT public.current_admin_group();

-- admin_groups: each admin sees and edits only their own area
CREATE POLICY "Admins read own admin area" ON public.admin_groups FOR SELECT TO authenticated
  USING (id = (SELECT public.current_admin_group()));
CREATE POLICY "Admins update own admin area" ON public.admin_groups FOR UPDATE TO authenticated
  USING (id = (SELECT public.current_admin_group())) WITH CHECK (id = (SELECT public.current_admin_group()));

-- scope every admin policy to the admin's own area
DROP POLICY "Admins manage clients" ON public.clients;
CREATE POLICY "Admins manage clients" ON public.clients FOR ALL TO authenticated
  USING (group_id = (SELECT public.current_admin_group())) WITH CHECK (group_id = (SELECT public.current_admin_group()));

DROP POLICY "Admins manage staff invites" ON public.staff_invites;
CREATE POLICY "Admins manage staff invites" ON public.staff_invites FOR ALL TO authenticated
  USING (group_id = (SELECT public.current_admin_group())) WITH CHECK (group_id = (SELECT public.current_admin_group()));

DROP POLICY "Admins manage billing codes" ON public.billing_codes;
CREATE POLICY "Admins manage billing codes" ON public.billing_codes FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));
DROP POLICY "Admins manage client logins" ON public.client_logins;
CREATE POLICY "Admins manage client logins" ON public.client_logins FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));
DROP POLICY "Admins manage shop codes" ON public.client_shop_codes;
CREATE POLICY "Admins manage shop codes" ON public.client_shop_codes FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));
DROP POLICY "Admins manage events" ON public.events;
CREATE POLICY "Admins manage events" ON public.events FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));
DROP POLICY "Admins manage inventory" ON public.inventory_items;
CREATE POLICY "Admins manage inventory" ON public.inventory_items FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));
DROP POLICY "Admins manage orders" ON public.orders;
CREATE POLICY "Admins manage orders" ON public.orders FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));
DROP POLICY "Admins manage cards" ON public.payment_cards;
CREATE POLICY "Admins manage cards" ON public.payment_cards FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));
DROP POLICY "Admins manage team members" ON public.team_members;
CREATE POLICY "Admins manage team members" ON public.team_members FOR ALL TO authenticated
  USING (client_id IN (SELECT public.admin_client_ids())) WITH CHECK (client_id IN (SELECT public.admin_client_ids()));

DROP POLICY "Admins manage event documents" ON public.event_documents;
CREATE POLICY "Admins manage event documents" ON public.event_documents FOR ALL TO authenticated
  USING (event_id IN (SELECT e.id FROM public.events e WHERE e.client_id IN (SELECT public.admin_client_ids())))
  WITH CHECK (event_id IN (SELECT e.id FROM public.events e WHERE e.client_id IN (SELECT public.admin_client_ids())));
DROP POLICY "Admins manage event items" ON public.event_items;
CREATE POLICY "Admins manage event items" ON public.event_items FOR ALL TO authenticated
  USING (event_id IN (SELECT e.id FROM public.events e WHERE e.client_id IN (SELECT public.admin_client_ids())))
  WITH CHECK (event_id IN (SELECT e.id FROM public.events e WHERE e.client_id IN (SELECT public.admin_client_ids())));
DROP POLICY "Admins manage order items" ON public.order_items;
CREATE POLICY "Admins manage order items" ON public.order_items FOR ALL TO authenticated
  USING (order_id IN (SELECT o.id FROM public.orders o WHERE o.client_id IN (SELECT public.admin_client_ids())))
  WITH CHECK (order_id IN (SELECT o.id FROM public.orders o WHERE o.client_id IN (SELECT public.admin_client_ids())));
DROP POLICY "Admins manage internal notes" ON public.inventory_internal_notes;
CREATE POLICY "Admins manage internal notes" ON public.inventory_internal_notes FOR ALL TO authenticated
  USING (item_id IN (SELECT i.id FROM public.inventory_items i WHERE i.client_id IN (SELECT public.admin_client_ids())))
  WITH CHECK (item_id IN (SELECT i.id FROM public.inventory_items i WHERE i.client_id IN (SELECT public.admin_client_ids())));

DROP POLICY "Users read own roles" ON public.user_roles;
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- replaced single-row tables: read-only for the original area
DROP POLICY "Admins manage the admin code" ON public.admin_access_code;
CREATE POLICY "Original area reads old admin code" ON public.admin_access_code FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_group()) = 'aaaaaaaa-0000-4000-8000-000000000001');
COMMENT ON TABLE public.admin_access_code IS 'DEPRECATED: replaced by admin_groups.code';
DROP POLICY "Admins manage settings" ON public.app_settings;
CREATE POLICY "Original area reads old settings" ON public.app_settings FOR SELECT TO authenticated
  USING ((SELECT public.current_admin_group()) = 'aaaaaaaa-0000-4000-8000-000000000001');
COMMENT ON TABLE public.app_settings IS 'DEPRECATED: replaced by admin_groups.events_email';

-- uploaded files
DROP POLICY "Admins manage inventory images" ON storage.objects;
CREATE POLICY "Admins manage inventory images" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'inventory-images' AND (storage.foldername(name))[1] IN (SELECT c::text FROM public.admin_client_ids() c))
  WITH CHECK (bucket_id = 'inventory-images' AND (storage.foldername(name))[1] IN (SELECT c::text FROM public.admin_client_ids() c));
DROP POLICY "Admins manage event documents files" ON storage.objects;
CREATE POLICY "Admins manage event documents files" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'event-documents' AND (storage.foldername(name))[1] IN (SELECT e.id::text FROM public.events e WHERE e.client_id IN (SELECT public.admin_client_ids())))
  WITH CHECK (bucket_id = 'event-documents' AND (storage.foldername(name))[1] IN (SELECT e.id::text FROM public.events e WHERE e.client_id IN (SELECT public.admin_client_ids())));

-- changing the area's code: once per hour, never reveals more than "taken"
CREATE FUNCTION public.set_admin_code(p_code text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g uuid := public.current_admin_group(); last_change timestamptz;
BEGIN
  IF g IS NULL THEN RAISE EXCEPTION 'Only admins can change the admin code.'; END IF;
  IF p_code IS NULL OR p_code !~ '^[0-9]{4}$' THEN RAISE EXCEPTION 'Use exactly 4 digits.'; END IF;
  SELECT code_changed_at INTO last_change FROM public.admin_groups WHERE id = g FOR UPDATE;
  IF last_change IS NOT NULL AND last_change > now() - interval '1 hour' THEN RETURN 'wait'; END IF;
  UPDATE public.admin_groups SET code_changed_at = now() WHERE id = g;
  IF EXISTS (SELECT 1 FROM public.admin_groups WHERE code = p_code AND id <> g) THEN RETURN 'taken'; END IF;
  UPDATE public.admin_groups SET code = p_code WHERE id = g;
  RETURN 'ok';
END $$;
REVOKE EXECUTE ON FUNCTION public.set_admin_code(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.set_admin_code(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.my_access() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  _uid uuid := auth.uid();
  _email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  _client record;
  _invite_group uuid;
  _group record;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'admin') ON CONFLICT DO NOTHING;
  ELSIF _email <> '' THEN
    SELECT group_id INTO _invite_group FROM public.staff_invites WHERE lower(email) = _email LIMIT 1;
    IF FOUND THEN
      INSERT INTO public.user_roles (user_id, role, group_id) VALUES (_uid, 'admin', _invite_group) ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  SELECT c.id, c.name INTO _client
  FROM public.client_logins l JOIN public.clients c ON c.id = l.client_id
  WHERE lower(l.email) = _email LIMIT 1;

  SELECT g.id, g.name INTO _group
  FROM public.user_roles r JOIN public.admin_groups g ON g.id = r.group_id
  WHERE r.user_id = _uid AND r.role = 'admin' LIMIT 1;

  RETURN jsonb_build_object(
    'is_admin', public.has_role(_uid, 'admin'),
    'client_id', _client.id,
    'client_name', _client.name,
    'email', _email,
    'group_id', _group.id,
    'group_name', _group.name
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_place_order(p_event_id uuid, p_team_member_id uuid, p_billing_code_id uuid, p_shipping_carrier text, p_notes text, p_items jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only Ortiz&Co. staff can enter orders here.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.events e WHERE e.id = p_event_id AND e.client_id IN (SELECT public.admin_client_ids())) THEN
    RAISE EXCEPTION 'This event is not available.';
  END IF;
  RETURN public.create_order_checked(p_event_id, p_team_member_id, p_billing_code_id, p_shipping_carrier,
    p_notes, p_items, auth.uid(), auth.jwt() ->> 'email');
END;
$function$;

DO $do$
DECLARE def text; patched text;
BEGIN
  def := pg_get_functiondef('public.admin_edit_order(uuid,integer,jsonb,jsonb)'::regprocedure);
  patched := replace(def, 'SELECT * INTO o FROM public.orders WHERE id=p_order_id FOR UPDATE;',
    'SELECT * INTO o FROM public.orders WHERE id=p_order_id AND client_id IN (SELECT public.admin_client_ids()) FOR UPDATE;');
  IF patched = def THEN RAISE EXCEPTION 'admin_edit_order was not patched'; END IF;
  EXECUTE patched;
END $do$;