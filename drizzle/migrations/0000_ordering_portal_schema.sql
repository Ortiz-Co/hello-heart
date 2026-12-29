
-- Roles
CREATE TYPE public.app_role AS ENUM ('admin');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin')
$$;

CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE TABLE public.staff_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX staff_invites_email_idx ON public.staff_invites (lower(email));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_invites TO authenticated;
GRANT ALL ON public.staff_invites TO service_role;
ALTER TABLE public.staff_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage staff invites" ON public.staff_invites FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Clients
CREATE TABLE public.clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  contact_name text,
  contact_email text,
  contact_phone text,
  billing_address text,
  confirmation_email text,
  fedex_account text,
  ups_account text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clients TO authenticated;
GRANT ALL ON public.clients TO service_role;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.client_logins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX client_logins_email_idx ON public.client_logins (lower(email));
CREATE INDEX client_logins_client_idx ON public.client_logins (client_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_logins TO authenticated;
GRANT ALL ON public.client_logins TO service_role;
ALTER TABLE public.client_logins ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.current_client_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT client_id FROM public.client_logins
  WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  LIMIT 1
$$;

CREATE POLICY "Admins manage clients" ON public.clients FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own company" ON public.clients FOR SELECT TO authenticated
  USING (id = public.current_client_id());

CREATE POLICY "Admins manage client logins" ON public.client_logins FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Logins read own row" ON public.client_logins FOR SELECT TO authenticated
  USING (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

CREATE TABLE public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text,
  title text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX team_members_client_idx ON public.team_members (client_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_members TO authenticated;
GRANT ALL ON public.team_members TO service_role;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage team members" ON public.team_members FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own team" ON public.team_members FOR SELECT TO authenticated
  USING (client_id = public.current_client_id());

CREATE TABLE public.billing_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  code text NOT NULL,
  description text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX billing_codes_client_idx ON public.billing_codes (client_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.billing_codes TO authenticated;
GRANT ALL ON public.billing_codes TO service_role;
ALTER TABLE public.billing_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage billing codes" ON public.billing_codes FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own billing codes" ON public.billing_codes FOR SELECT TO authenticated
  USING (client_id = public.current_client_id());

CREATE TABLE public.payment_cards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  nickname text NOT NULL,
  cardholder_name text,
  brand text,
  last4 text NOT NULL CHECK (last4 ~ '^[0-9]{4}$'),
  exp_month integer CHECK (exp_month BETWEEN 1 AND 12),
  exp_year integer CHECK (exp_year BETWEEN 2000 AND 2100),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_cards_client_idx ON public.payment_cards (client_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_cards TO authenticated;
GRANT ALL ON public.payment_cards TO service_role;
ALTER TABLE public.payment_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage cards" ON public.payment_cards FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own cards" ON public.payment_cards FOR SELECT TO authenticated
  USING (client_id = public.current_client_id());
CREATE POLICY "Clients add own cards" ON public.payment_cards FOR INSERT TO authenticated
  WITH CHECK (client_id = public.current_client_id());
CREATE POLICY "Clients remove own cards" ON public.payment_cards FOR DELETE TO authenticated
  USING (client_id = public.current_client_id());

-- Events
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date,
  city text,
  venue text,
  booth text,
  shipping_address text,
  shipping_deadline date,
  delivery_date date,
  instructions text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_client_idx ON public.events (client_id, start_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage events" ON public.events FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own events" ON public.events FOR SELECT TO authenticated
  USING (client_id = public.current_client_id());

CREATE TABLE public.event_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'document' CHECK (kind IN ('exhibitor_kit', 'document')),
  file_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_documents_event_idx ON public.event_documents (event_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_documents TO authenticated;
GRANT ALL ON public.event_documents TO service_role;
ALTER TABLE public.event_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage event documents" ON public.event_documents FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own event documents" ON public.event_documents FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND e.client_id = public.current_client_id()));

-- Inventory
CREATE TABLE public.inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  category text NOT NULL,
  subcategory text,
  name text NOT NULL,
  description text,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  image_url text,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_items_client_idx ON public.inventory_items (client_id, category, sort_order);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_items TO authenticated;
GRANT ALL ON public.inventory_items TO service_role;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage inventory" ON public.inventory_items FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own inventory" ON public.inventory_items FOR SELECT TO authenticated
  USING (client_id = public.current_client_id() AND active);

CREATE TABLE public.inventory_internal_notes (
  item_id uuid PRIMARY KEY REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  notes text NOT NULL DEFAULT ''
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.inventory_internal_notes TO authenticated;
GRANT ALL ON public.inventory_internal_notes TO service_role;
ALTER TABLE public.inventory_internal_notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage internal notes" ON public.inventory_internal_notes FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TABLE public.event_items (
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  PRIMARY KEY (event_id, item_id)
);
CREATE INDEX event_items_item_idx ON public.event_items (item_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_items TO authenticated;
GRANT ALL ON public.event_items TO service_role;
ALTER TABLE public.event_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage event items" ON public.event_items FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own event items" ON public.event_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND e.client_id = public.current_client_id()));

-- Orders
CREATE TYPE public.order_status AS ENUM ('submitted', 'processing', 'shipped', 'delivered', 'cancelled');

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number bigint GENERATED ALWAYS AS IDENTITY (START WITH 1001) UNIQUE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  team_member_id uuid REFERENCES public.team_members(id) ON DELETE SET NULL,
  team_member_name text NOT NULL,
  team_member_email text,
  billing_code text,
  shipping_carrier text NOT NULL CHECK (shipping_carrier IN ('fedex', 'ups')),
  shipping_account text NOT NULL,
  payment_card_label text,
  notes text,
  status public.order_status NOT NULL DEFAULT 'submitted',
  submitted_by uuid NOT NULL,
  submitted_by_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_client_idx ON public.orders (client_id, created_at DESC);
CREATE INDEX orders_event_idx ON public.orders (event_id);
CREATE INDEX orders_team_member_idx ON public.orders (team_member_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage orders" ON public.orders FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own orders" ON public.orders FOR SELECT TO authenticated
  USING (client_id = public.current_client_id());

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  item_id uuid REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  category text,
  quantity integer NOT NULL CHECK (quantity > 0)
);
CREATE INDEX order_items_order_idx ON public.order_items (order_id);
CREATE INDEX order_items_item_idx ON public.order_items (item_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage order items" ON public.order_items FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Clients read own order items" ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.client_id = public.current_client_id()));

-- Access check after sign-in: claims staff invites, bootstraps the first admin
CREATE OR REPLACE FUNCTION public.my_access()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  _client record;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'admin') ON CONFLICT DO NOTHING;
  ELSIF _email <> '' AND EXISTS (SELECT 1 FROM public.staff_invites WHERE lower(email) = _email) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_uid, 'admin') ON CONFLICT DO NOTHING;
  END IF;

  SELECT c.id, c.name INTO _client
  FROM public.client_logins l JOIN public.clients c ON c.id = l.client_id
  WHERE lower(l.email) = _email LIMIT 1;

  RETURN jsonb_build_object(
    'is_admin', public.has_role(_uid, 'admin'),
    'client_id', _client.id,
    'client_name', _client.name,
    'email', _email
  );
END;
$$;
REVOKE ALL ON FUNCTION public.my_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_access() TO authenticated;

-- Place an order with every rule checked in one step
CREATE OR REPLACE FUNCTION public.place_order(
  p_event_id uuid,
  p_team_member_id uuid,
  p_billing_code_id uuid,
  p_shipping_carrier text,
  p_payment_card_id uuid,
  p_notes text,
  p_items jsonb
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _cid uuid := public.current_client_id();
  _client public.clients%ROWTYPE;
  _event public.events%ROWTYPE;
  _member public.team_members%ROWTYPE;
  _code text;
  _card text;
  _account text;
  _order_id uuid;
  _line record;
  _item public.inventory_items%ROWTYPE;
  _count integer := 0;
BEGIN
  IF _cid IS NULL THEN
    RAISE EXCEPTION 'Your sign-in is not linked to a client account.';
  END IF;
  SELECT * INTO _client FROM public.clients WHERE id = _cid;

  SELECT * INTO _event FROM public.events WHERE id = p_event_id AND client_id = _cid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That event is not available.';
  END IF;
  IF coalesce(_event.end_date, _event.start_date) < current_date THEN
    RAISE EXCEPTION 'This event has already ended.';
  END IF;

  SELECT * INTO _member FROM public.team_members WHERE id = p_team_member_id AND client_id = _cid AND active;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Please choose who is placing this order.';
  END IF;

  IF p_billing_code_id IS NOT NULL THEN
    SELECT code || coalesce(' — ' || description, '') INTO _code
    FROM public.billing_codes WHERE id = p_billing_code_id AND client_id = _cid AND active;
    IF _code IS NULL THEN
      RAISE EXCEPTION 'That billing code is not available.';
    END IF;
  ELSIF EXISTS (SELECT 1 FROM public.billing_codes WHERE client_id = _cid AND active) THEN
    RAISE EXCEPTION 'Please choose a billing code.';
  END IF;

  IF p_shipping_carrier = 'fedex' THEN
    _account := _client.fedex_account;
  ELSIF p_shipping_carrier = 'ups' THEN
    _account := _client.ups_account;
  ELSE
    RAISE EXCEPTION 'Please choose a shipping account.';
  END IF;
  IF coalesce(trim(_account), '') = '' THEN
    RAISE EXCEPTION 'No account number is on file for that carrier.';
  END IF;

  IF p_payment_card_id IS NOT NULL THEN
    SELECT nickname || ' ending ' || last4 INTO _card
    FROM public.payment_cards WHERE id = p_payment_card_id AND client_id = _cid;
    IF _card IS NULL THEN
      RAISE EXCEPTION 'That card is not on file.';
    END IF;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item to your order.';
  END IF;

  INSERT INTO public.orders (client_id, event_id, team_member_id, team_member_name, team_member_email,
    billing_code, shipping_carrier, shipping_account, payment_card_label, notes, submitted_by, submitted_by_email)
  VALUES (_cid, _event.id, _member.id, _member.name, _member.email, _code, p_shipping_carrier, _account, _card,
    nullif(trim(coalesce(p_notes, '')), ''), auth.uid(), auth.jwt() ->> 'email')
  RETURNING id INTO _order_id;

  FOR _line IN
    SELECT (x ->> 'item_id')::uuid AS item_id, sum((x ->> 'quantity')::integer) AS qty
    FROM jsonb_array_elements(p_items) x
    GROUP BY 1
  LOOP
    SELECT * INTO _item FROM public.inventory_items WHERE id = _line.item_id AND client_id = _cid AND active;
    IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.event_items WHERE event_id = _event.id AND item_id = _line.item_id) THEN
      RAISE EXCEPTION 'One of the items is not offered for this event.';
    END IF;
    IF _line.qty IS NULL OR _line.qty <= 0 THEN
      RAISE EXCEPTION 'Quantities must be at least 1.';
    END IF;
    IF _line.qty > _item.quantity THEN
      RAISE EXCEPTION 'Only % of "%" available.', _item.quantity, _item.name;
    END IF;
    INSERT INTO public.order_items (order_id, item_id, item_name, category, quantity)
    VALUES (_order_id, _item.id, _item.name, _item.category, _line.qty);
    _count := _count + 1;
  END LOOP;

  IF _count = 0 THEN
    RAISE EXCEPTION 'Add at least one item to your order.';
  END IF;

  RETURN _order_id;
END;
$$;
REVOKE ALL ON FUNCTION public.place_order(uuid, uuid, uuid, text, uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order(uuid, uuid, uuid, text, uuid, text, jsonb) TO authenticated;
