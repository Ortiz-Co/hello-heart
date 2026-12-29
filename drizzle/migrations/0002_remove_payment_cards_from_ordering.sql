
COMMENT ON TABLE public.payment_cards IS 'DEPRECATED: card storage not needed; unused';
COMMENT ON COLUMN public.orders.payment_card_label IS 'DEPRECATED: card storage not needed; unused';
DROP POLICY "Clients add own cards" ON public.payment_cards;
DROP POLICY "Clients remove own cards" ON public.payment_cards;
DROP POLICY "Clients read own cards" ON public.payment_cards;

DROP FUNCTION public.place_order(uuid, uuid, uuid, text, uuid, text, jsonb);

CREATE OR REPLACE FUNCTION public.place_order(
  p_event_id uuid,
  p_team_member_id uuid,
  p_billing_code_id uuid,
  p_shipping_carrier text,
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

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item to your order.';
  END IF;

  INSERT INTO public.orders (client_id, event_id, team_member_id, team_member_name, team_member_email,
    billing_code, shipping_carrier, shipping_account, notes, submitted_by, submitted_by_email)
  VALUES (_cid, _event.id, _member.id, _member.name, _member.email, _code, p_shipping_carrier, _account,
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
REVOKE ALL ON FUNCTION public.place_order(uuid, uuid, uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order(uuid, uuid, uuid, text, text, jsonb) TO authenticated;
