CREATE OR REPLACE FUNCTION public.create_order_checked(
  p_event_id uuid,
  p_team_member_id uuid,
  p_billing_code_id uuid,
  p_shipping_carrier text,
  p_notes text,
  p_items jsonb,
  p_submitted_by uuid,
  p_submitted_by_email text
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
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
  _limited boolean;
BEGIN
  SELECT * INTO _event FROM public.events WHERE id = p_event_id;
  IF NOT FOUND THEN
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

  _limited := EXISTS (SELECT 1 FROM public.event_items WHERE event_id = _event.id);

  INSERT INTO public.orders (client_id, event_id, team_member_id, team_member_name, team_member_email,
    billing_code, shipping_carrier, shipping_account, notes, submitted_by, submitted_by_email)
  VALUES (_cid, _event.id, _member.id, _member.name, _member.email, _code, p_shipping_carrier, _account,
    nullif(trim(coalesce(p_notes, '')), ''), p_submitted_by, p_submitted_by_email)
  RETURNING id INTO _order_id;

  FOR _line IN
    SELECT (x ->> 'item_id')::uuid AS item_id, sum((x ->> 'quantity')::integer) AS qty
    FROM jsonb_array_elements(p_items) x
    GROUP BY 1
  LOOP
    SELECT * INTO _item FROM public.inventory_items WHERE id = _line.item_id AND client_id = _cid AND active;
    IF NOT FOUND OR (_limited AND NOT EXISTS (SELECT 1 FROM public.event_items WHERE event_id = _event.id AND item_id = _line.item_id)) THEN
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
    RAISE EXCEPTION 'Add at least one item to the order.';
  END IF;

  RETURN _order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.shop_catalog(p_client_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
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
        'id', e.id, 'name', e.name, 'start_date', e.start_date, 'end_date', e.end_date, 'city', e.city,
        'venue', e.venue, 'booth', e.booth, 'shipping_deadline', e.shipping_deadline, 'delivery_date', e.delivery_date,
        'item_ids', (SELECT jsonb_agg(ei.item_id) FROM public.event_items ei WHERE ei.event_id = e.id)
      ) ORDER BY e.start_date)
      FROM public.events e
      WHERE e.client_id = c.id AND coalesce(e.end_date, e.start_date) >= current_date), '[]'::jsonb),
    'items', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'category', i.category, 'subcategory', i.subcategory,
        'description', i.description, 'quantity', i.quantity, 'image_url', i.image_url, 'image_path', i.image_path
      ) ORDER BY i.category, i.sort_order)
      FROM public.inventory_items i WHERE i.client_id = c.id AND i.active), '[]'::jsonb)
  )
  FROM public.clients c WHERE c.id = p_client_id
$$;