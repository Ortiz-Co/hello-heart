-- The whole database. It is created on first use (see src/lib/db.server.ts).
-- Order and stock rules live in the functions here, so every way of ordering follows them.

CREATE TYPE public.order_status AS ENUM (
    'submitted',
    'processing',
    'shipped',
    'delivered',
    'cancelled'
);

SET default_tablespace = '';

SET default_table_access_method = heap;

CREATE TABLE public.code_attempts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    ip text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.billing_codes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id uuid NOT NULL,
    code text NOT NULL,
    description text,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.client_shop_codes (
    client_id uuid NOT NULL,
    code text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT client_shop_codes_code_check CHECK ((code ~ '^[0-9]{4}$'::text))
);

CREATE TABLE public.clients (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    contact_name text,
    contact_email text,
    contact_phone text,
    billing_address text,
    confirmation_email text,
    fedex_account text,
    ups_account text,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    logo_url text
);

CREATE TABLE public.event_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    name text NOT NULL,
    kind text DEFAULT 'document'::text NOT NULL,
    file_path text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT event_documents_kind_check CHECK ((kind = ANY (ARRAY['exhibitor_kit'::text, 'document'::text])))
);

CREATE TABLE public.event_invoices (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    event_id uuid NOT NULL,
    name text NOT NULL,
    file_path text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id uuid NOT NULL,
    name text NOT NULL,
    start_date date,
    end_date date,
    city text,
    venue text,
    booth text,
    shipping_address text,
    shipping_deadline date,
    delivery_date date,
    instructions text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    archived boolean DEFAULT false NOT NULL,
    warehouse_delivery_date date,
    date_label text,
    CONSTRAINT events_date_required CHECK (((start_date IS NOT NULL) OR (NULLIF(TRIM(BOTH FROM date_label), ''::text) IS NOT NULL)))
);

CREATE TABLE public.inventory_internal_notes (
    item_id uuid NOT NULL,
    notes text DEFAULT ''::text NOT NULL
);

CREATE TABLE public.inventory_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id uuid NOT NULL,
    category text NOT NULL,
    subcategory text,
    name text NOT NULL,
    description text,
    quantity integer DEFAULT 0 NOT NULL,
    image_url text,
    active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    image_path text,
    CONSTRAINT inventory_items_quantity_check CHECK ((quantity >= 0))
);

CREATE TABLE public.order_ai_summaries (
    order_id uuid NOT NULL,
    source_hash text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    summary text,
    error text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT order_ai_summaries_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'complete'::text, 'failed'::text])))
);

CREATE TABLE public.order_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_id uuid NOT NULL,
    item_id uuid,
    item_name text NOT NULL,
    category text,
    quantity integer NOT NULL,
    CONSTRAINT order_items_quantity_check CHECK ((quantity > 0))
);

CREATE TABLE public.orders (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    order_number bigint NOT NULL,
    client_id uuid NOT NULL,
    event_id uuid NOT NULL,
    team_member_id uuid,
    team_member_name text NOT NULL,
    team_member_email text,
    billing_code text,
    shipping_carrier text NOT NULL,
    shipping_account text NOT NULL,
    payment_card_label text,
    notes text,
    status public.order_status DEFAULT 'submitted'::public.order_status NOT NULL,
    submitted_by uuid,
    submitted_by_email text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    edit_revision integer DEFAULT 0 NOT NULL,
    tracking_number text,
    CONSTRAINT orders_shipping_carrier_check CHECK ((shipping_carrier = ANY (ARRAY['fedex'::text, 'ups'::text]))),
    CONSTRAINT orders_tracking_number_length CHECK (((tracking_number IS NULL) OR (length(tracking_number) <= 200)))
);

ALTER TABLE public.orders ALTER COLUMN order_number ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.orders_order_number_seq
    START WITH 1001
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

CREATE TABLE public.shop_carts (
    team_member_id uuid NOT NULL,
    client_id uuid NOT NULL,
    event_id uuid,
    items jsonb DEFAULT '{}'::jsonb NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.team_members (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    client_id uuid NOT NULL,
    name text NOT NULL,
    email text,
    title text,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    credit_card_last4 text,
    CONSTRAINT team_members_credit_card_last4_check CHECK (((credit_card_last4 IS NULL) OR (credit_card_last4 ~ '^[0-9]{4}$'::text)))
);

CREATE FUNCTION public.admin_edit_order(p_client_ids uuid[], p_order_id uuid, p_revision integer, p_details jsonb, p_lines jsonb) RETURNS void
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE o public.orders%ROWTYPE; l record; r record; old_qty bigint; new_qty bigint; delta bigint; stock integer; product_name text; product_active boolean; new_line_count integer := 0;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=p_order_id AND client_id = ANY (p_client_ids) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found.'; END IF;
 IF o.edit_revision <> p_revision THEN RAISE EXCEPTION 'This order changed. Close the editor and reopen it before saving.'; END IF;
 IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines)<1 OR jsonb_array_length(p_lines)>500 THEN RAISE EXCEPTION 'Keep at least one product in the order.'; END IF;
 IF coalesce(trim(p_details->>'team_member_name'),'')='' OR length(p_details->>'team_member_name')>200 THEN RAISE EXCEPTION 'Enter a team member name.'; END IF;
 IF p_details->>'shipping_carrier' NOT IN ('fedex','ups') OR coalesce(trim(p_details->>'shipping_account'),'')='' THEN RAISE EXCEPTION 'Enter a carrier and shipping account.'; END IF;
 IF length(coalesce(p_details->>'notes',''))>4000 OR length(coalesce(p_details->>'shipping_account',''))>200 OR length(coalesce(p_details->>'billing_code',''))>500 OR length(coalesce(p_details->>'team_member_email',''))>320 THEN RAISE EXCEPTION 'One of the fields is too long.'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_lines) x WHERE (x->>'quantity')::integer IS NULL OR (x->>'quantity')::integer<1 OR (x->>'quantity')::integer>100000) THEN RAISE EXCEPTION 'Quantities must be between 1 and 100000.'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_lines) x WHERE x->>'line_id' IS NOT NULL GROUP BY x->>'line_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate order line.'; END IF;
 FOR l IN SELECT x FROM jsonb_array_elements(p_lines) x LOOP
  IF l.x->>'line_id' IS NOT NULL THEN
   IF NOT EXISTS (SELECT 1 FROM public.order_items WHERE id=(l.x->>'line_id')::uuid AND order_id=o.id AND item_id IS NOT DISTINCT FROM (l.x->>'item_id')::uuid) THEN RAISE EXCEPTION 'Invalid order line. Reopen the editor.'; END IF;
   IF l.x->>'item_id' IS NULL AND (l.x->>'quantity')::integer <> (SELECT quantity FROM public.order_items WHERE id=(l.x->>'line_id')::uuid) THEN RAISE EXCEPTION 'A deleted product quantity cannot be changed.'; END IF;
  ELSE
   IF NOT EXISTS (SELECT 1 FROM public.inventory_items WHERE id=(l.x->>'item_id')::uuid AND client_id=o.client_id AND active) THEN RAISE EXCEPTION 'Choose an available product from this client.'; END IF;
  END IF;
 END LOOP;
 FOR r IN SELECT id FROM public.inventory_items WHERE id IN (SELECT item_id FROM public.order_items WHERE order_id=o.id UNION SELECT (x->>'item_id')::uuid FROM jsonb_array_elements(p_lines) x) ORDER BY id FOR UPDATE LOOP
  SELECT coalesce(sum(quantity),0) INTO old_qty FROM public.order_items WHERE order_id=o.id AND item_id=r.id;
  SELECT coalesce(sum((x->>'quantity')::integer),0) INTO new_qty FROM jsonb_array_elements(p_lines) x WHERE (x->>'item_id')::uuid=r.id;
  delta:=new_qty-old_qty;
  SELECT quantity,name,active INTO stock,product_name,product_active FROM public.inventory_items WHERE id=r.id AND client_id=o.client_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invalid product for this client.'; END IF;
  IF delta>0 AND NOT product_active THEN RAISE EXCEPTION '"%" is hidden and cannot be increased.', product_name; END IF;
  IF o.status <> 'cancelled' THEN
   IF delta>stock THEN RAISE EXCEPTION 'Not enough stock for "%". Only % additional units available.',product_name,stock; END IF;
   UPDATE public.inventory_items SET quantity=(quantity-delta)::integer WHERE id=r.id;
  END IF;
 END LOOP;
 DELETE FROM public.order_items WHERE order_id=o.id AND id NOT IN (SELECT (x->>'line_id')::uuid FROM jsonb_array_elements(p_lines) x WHERE x->>'line_id' IS NOT NULL);
 FOR l IN SELECT x FROM jsonb_array_elements(p_lines) x LOOP
  IF l.x->>'line_id' IS NOT NULL THEN
   UPDATE public.order_items SET quantity=(l.x->>'quantity')::integer WHERE id=(l.x->>'line_id')::uuid AND order_id=o.id;
  ELSE
   INSERT INTO public.order_items(order_id,item_id,item_name,category,quantity) SELECT o.id,id,name,category,(l.x->>'quantity')::integer FROM public.inventory_items WHERE id=(l.x->>'item_id')::uuid AND client_id=o.client_id;
  END IF;
 END LOOP;
 UPDATE public.orders SET team_member_name=trim(p_details->>'team_member_name'),team_member_email=nullif(trim(p_details->>'team_member_email'),''),billing_code=nullif(trim(p_details->>'billing_code'),''),shipping_carrier=p_details->>'shipping_carrier',shipping_account=trim(p_details->>'shipping_account'),notes=nullif(trim(p_details->>'notes'),'') WHERE id=o.id;
END $$;

CREATE FUNCTION public.bump_order_edit_revision() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$ BEGIN NEW.edit_revision := OLD.edit_revision + 1; RETURN NEW; END $$;

CREATE FUNCTION public.create_order_checked(p_event_id uuid, p_team_member_id uuid, p_billing_code_id uuid, p_shipping_carrier text, p_notes text, p_items jsonb, p_submitted_by uuid, p_submitted_by_email text) RETURNS uuid
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  _cid uuid;
  _client public.clients%ROWTYPE;
  _event public.events%ROWTYPE;
  _member public.team_members%ROWTYPE;
  _code text;
  _account text;
  _order_id uuid;
  _line record;
  _item public.inventory_items%ROWTYPE;
  _count integer := 0;
BEGIN
  SELECT * INTO _event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND OR _event.archived THEN
    RAISE EXCEPTION 'That event is not available.';
  END IF;
  _cid := _event.client_id;
  SELECT * INTO _client FROM public.clients WHERE id = _cid;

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

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item to the order.';
  END IF;

  INSERT INTO public.orders (client_id, event_id, team_member_id, team_member_name, team_member_email,
    billing_code, shipping_carrier, shipping_account, notes, submitted_by, submitted_by_email)
  VALUES (_cid, _event.id, _member.id, _member.name, _member.email, _code, p_shipping_carrier, _account,
    nullif(trim(coalesce(p_notes, '')), ''), p_submitted_by, p_submitted_by_email)
  RETURNING id INTO _order_id;

  -- Lock each product row (in a fixed order) so two orders can't both take the last units.
  FOR _line IN
    SELECT (x ->> 'item_id')::uuid AS item_id, sum((x ->> 'quantity')::integer) AS qty
    FROM jsonb_array_elements(p_items) x
    GROUP BY 1
    ORDER BY 1
  LOOP
    SELECT * INTO _item FROM public.inventory_items WHERE id = _line.item_id AND client_id = _cid AND active FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'One of the items is no longer available.';
    END IF;
    IF _line.qty IS NULL OR _line.qty <= 0 THEN
      RAISE EXCEPTION 'Quantities must be at least 1.';
    END IF;
    IF _item.quantity <= 0 THEN
      RAISE EXCEPTION '"%" is now out of stock. Please remove it from your order.', _item.name;
    END IF;
    IF _line.qty > _item.quantity THEN
      RAISE EXCEPTION 'Only % of "%" left. Please lower the quantity.', _item.quantity, _item.name;
    END IF;
    INSERT INTO public.order_items (order_id, item_id, item_name, category, quantity)
    VALUES (_order_id, _item.id, _item.name, _item.category, _line.qty);
    UPDATE public.inventory_items SET quantity = quantity - _line.qty WHERE id = _item.id;
    _count := _count + 1;
  END LOOP;

  IF _count = 0 THEN
    RAISE EXCEPTION 'Add at least one item to the order.';
  END IF;

  RETURN _order_id;
END;
$$;

CREATE FUNCTION public.orders_restock_on_cancel() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  _line record;
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    UPDATE public.inventory_items i
    SET quantity = i.quantity + l.qty
    FROM (SELECT item_id, sum(quantity) AS qty FROM public.order_items
          WHERE order_id = NEW.id AND item_id IS NOT NULL GROUP BY 1) l
    WHERE i.id = l.item_id;
  ELSIF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
    FOR _line IN
      SELECT item_id, sum(quantity) AS qty FROM public.order_items
      WHERE order_id = NEW.id AND item_id IS NOT NULL GROUP BY 1 ORDER BY 1
    LOOP
      UPDATE public.inventory_items SET quantity = quantity - _line.qty
      WHERE id = _line.item_id AND quantity >= _line.qty;
      IF NOT FOUND AND EXISTS (SELECT 1 FROM public.inventory_items WHERE id = _line.item_id) THEN
        RAISE EXCEPTION 'Not enough stock left to reopen this order.';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.shop_catalog(p_client_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  SELECT jsonb_build_object(
    'client', jsonb_build_object('id', c.id, 'name', c.name),
    'team', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'title', m.title) ORDER BY m.name)
      FROM public.team_members m WHERE m.client_id = c.id AND m.active), '[]'::jsonb),
    'billing_codes', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'description', b.description) ORDER BY b.code)
      FROM public.billing_codes b WHERE b.client_id = c.id AND b.active), '[]'::jsonb),
    'carriers', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', v.id, 'label', v.label, 'account_hint', right(trim(v.acct), 4)) ORDER BY v.ord)
      FROM (VALUES (1, 'fedex', 'FedEx', c.fedex_account), (2, 'ups', 'UPS', c.ups_account)) v(ord, id, label, acct)
      WHERE coalesce(trim(v.acct), '') <> ''), '[]'::jsonb),
    'events', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', e.id, 'name', e.name, 'start_date', e.start_date, 'end_date', e.end_date, 'date_label', e.date_label, 'city', e.city,
        'venue', e.venue, 'booth', e.booth, 'shipping_deadline', e.shipping_deadline, 'delivery_date', e.delivery_date, 'warehouse_delivery_date', e.warehouse_delivery_date
      ) ORDER BY e.start_date)
      FROM public.events e
      WHERE e.client_id = c.id AND NOT e.archived AND (coalesce(e.end_date, e.start_date) IS NULL OR coalesce(e.end_date, e.start_date) >= current_date)), '[]'::jsonb),
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'category', i.category, 'subcategory', i.subcategory,
        'description', i.description, 'quantity', i.quantity, 'image_url', i.image_url, 'image_path', i.image_path
      ) ORDER BY i.category, i.sort_order)
      FROM public.inventory_items i WHERE i.client_id = c.id AND i.active), '[]'::jsonb)
  )
  FROM public.clients c WHERE c.id = p_client_id
$$;

CREATE FUNCTION public.shop_event(p_event_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE
    SET search_path TO 'public'
    AS $$
  SELECT jsonb_build_object(
    'event', jsonb_build_object(
      'id', e.id, 'client_id', e.client_id, 'name', e.name, 'start_date', e.start_date, 'end_date', e.end_date, 'date_label', e.date_label,
      'city', e.city, 'venue', e.venue, 'booth', e.booth, 'shipping_address', e.shipping_address,
      'shipping_deadline', e.shipping_deadline, 'delivery_date', e.delivery_date, 'warehouse_delivery_date', e.warehouse_delivery_date, 'instructions', e.instructions
    ),
    'documents', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'kind', d.kind, 'file_path', d.file_path) ORDER BY d.created_at)
      FROM public.event_documents d WHERE d.event_id = e.id), '[]'::jsonb),
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'category', i.category, 'subcategory', i.subcategory,
        'description', i.description, 'quantity', i.quantity, 'image_url', i.image_url, 'image_path', i.image_path
      ) ORDER BY i.category, i.sort_order)
      FROM public.inventory_items i
      WHERE i.active AND i.client_id = e.client_id), '[]'::jsonb)
  )
  FROM public.events e
  WHERE e.id = p_event_id AND NOT e.archived AND (coalesce(e.end_date, e.start_date) IS NULL OR coalesce(e.end_date, e.start_date) >= current_date)
$$;

CREATE FUNCTION public.shop_place_order(p_event_id uuid, p_team_member_id uuid, p_billing_code_id uuid, p_shipping_carrier text, p_notes text, p_items jsonb) RETURNS jsonb
    LANGUAGE plpgsql
    SET search_path TO 'public'
    AS $$
DECLARE
  _id uuid;
BEGIN
  _id := public.create_order_checked(p_event_id, p_team_member_id, p_billing_code_id, p_shipping_carrier,
    p_notes, p_items, NULL, NULL);
  RETURN (SELECT jsonb_build_object('id', o.id, 'order_number', o.order_number) FROM public.orders o WHERE o.id = _id);
END;
$$;

ALTER TABLE public.code_attempts
    ADD CONSTRAINT code_attempts_pkey PRIMARY KEY (id);

ALTER TABLE public.billing_codes
    ADD CONSTRAINT billing_codes_pkey PRIMARY KEY (id);

ALTER TABLE public.client_shop_codes
    ADD CONSTRAINT client_shop_codes_pkey PRIMARY KEY (client_id);

ALTER TABLE public.clients
    ADD CONSTRAINT clients_pkey PRIMARY KEY (id);

ALTER TABLE public.event_documents
    ADD CONSTRAINT event_documents_pkey PRIMARY KEY (id);

ALTER TABLE public.event_invoices
    ADD CONSTRAINT event_invoices_file_path_key UNIQUE (file_path);

ALTER TABLE public.event_invoices
    ADD CONSTRAINT event_invoices_pkey PRIMARY KEY (id);

ALTER TABLE public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);

ALTER TABLE public.inventory_internal_notes
    ADD CONSTRAINT inventory_internal_notes_pkey PRIMARY KEY (item_id);

ALTER TABLE public.inventory_items
    ADD CONSTRAINT inventory_items_pkey PRIMARY KEY (id);

ALTER TABLE public.order_ai_summaries
    ADD CONSTRAINT order_ai_summaries_pkey PRIMARY KEY (order_id, source_hash);

ALTER TABLE public.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (id);

ALTER TABLE public.orders
    ADD CONSTRAINT orders_order_number_key UNIQUE (order_number);

ALTER TABLE public.orders
    ADD CONSTRAINT orders_pkey PRIMARY KEY (id);

ALTER TABLE public.shop_carts
    ADD CONSTRAINT shop_carts_pkey PRIMARY KEY (team_member_id);

ALTER TABLE public.team_members
    ADD CONSTRAINT team_members_pkey PRIMARY KEY (id);

CREATE INDEX code_attempts_created_idx ON public.code_attempts USING btree (created_at);

CREATE INDEX billing_codes_client_idx ON public.billing_codes USING btree (client_id);

CREATE UNIQUE INDEX client_shop_codes_code_key ON public.client_shop_codes USING btree (code);

CREATE INDEX event_documents_event_idx ON public.event_documents USING btree (event_id);

CREATE INDEX event_invoices_event_id_idx ON public.event_invoices USING btree (event_id);

CREATE INDEX events_client_archived_idx ON public.events USING btree (client_id, archived);

CREATE INDEX events_client_idx ON public.events USING btree (client_id, start_date);

CREATE INDEX inventory_items_client_idx ON public.inventory_items USING btree (client_id, category, sort_order);

CREATE INDEX order_items_item_idx ON public.order_items USING btree (item_id);

CREATE INDEX order_items_order_idx ON public.order_items USING btree (order_id);

CREATE INDEX orders_client_idx ON public.orders USING btree (client_id, created_at DESC);

CREATE INDEX orders_event_idx ON public.orders USING btree (event_id);

CREATE INDEX orders_team_member_idx ON public.orders USING btree (team_member_id);

CREATE INDEX shop_carts_client_id_idx ON public.shop_carts USING btree (client_id);

CREATE INDEX shop_carts_event_id_idx ON public.shop_carts USING btree (event_id);

CREATE INDEX team_members_client_idx ON public.team_members USING btree (client_id);

CREATE TRIGGER orders_edit_revision BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.bump_order_edit_revision();

CREATE TRIGGER orders_restock_on_cancel AFTER UPDATE OF status ON public.orders FOR EACH ROW WHEN ((old.status IS DISTINCT FROM new.status)) EXECUTE FUNCTION public.orders_restock_on_cancel();

ALTER TABLE public.billing_codes
    ADD CONSTRAINT billing_codes_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE public.client_shop_codes
    ADD CONSTRAINT client_shop_codes_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE public.event_documents
    ADD CONSTRAINT event_documents_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;

ALTER TABLE public.event_invoices
    ADD CONSTRAINT event_invoices_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;

ALTER TABLE public.events
    ADD CONSTRAINT events_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE public.inventory_internal_notes
    ADD CONSTRAINT inventory_internal_notes_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.inventory_items(id) ON DELETE CASCADE;

ALTER TABLE public.inventory_items
    ADD CONSTRAINT inventory_items_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE public.order_ai_summaries
    ADD CONSTRAINT order_ai_summaries_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.order_items
    ADD CONSTRAINT order_items_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.inventory_items(id) ON DELETE SET NULL;

ALTER TABLE public.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.orders
    ADD CONSTRAINT orders_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE public.orders
    ADD CONSTRAINT orders_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE CASCADE;

ALTER TABLE public.orders
    ADD CONSTRAINT orders_team_member_id_fkey FOREIGN KEY (team_member_id) REFERENCES public.team_members(id) ON DELETE SET NULL;

ALTER TABLE public.shop_carts
    ADD CONSTRAINT shop_carts_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE public.shop_carts
    ADD CONSTRAINT shop_carts_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;

ALTER TABLE public.shop_carts
    ADD CONSTRAINT shop_carts_team_member_id_fkey FOREIGN KEY (team_member_id) REFERENCES public.team_members(id) ON DELETE CASCADE;

ALTER TABLE public.team_members
    ADD CONSTRAINT team_members_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

-- People who can open the admin area. Everyone signs in with Microsoft.
CREATE TABLE public.members (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
    entra_oid text UNIQUE,
    first_name text DEFAULT '' NOT NULL,
    last_name text DEFAULT '' NOT NULL,
    -- Full admins see every company, manage people and change shared settings.
    is_full_admin boolean DEFAULT false NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    last_seen_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

-- The companies everyone else can see.
CREATE TABLE public.member_clients (
    member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
    client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    PRIMARY KEY (member_id, client_id)
);

CREATE TABLE public.site_settings (
    id boolean DEFAULT true PRIMARY KEY CHECK (id),
    events_email text
);
INSERT INTO public.site_settings DEFAULT VALUES;
