CREATE OR REPLACE FUNCTION public.create_order_checked(p_event_id uuid, p_team_member_id uuid, p_billing_code_id uuid, p_shipping_carrier text, p_notes text, p_items jsonb, p_submitted_by uuid, p_submitted_by_email text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.event_items WHERE event_id = _event.id AND item_id = _line.item_id) THEN
      RAISE EXCEPTION 'One of the items is not offered for this event.';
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
$function$;

-- Cancelling an order puts its products back in stock; reopening it takes them out again.
CREATE OR REPLACE FUNCTION public.orders_restock_on_cancel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

REVOKE ALL ON FUNCTION public.orders_restock_on_cancel() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER orders_restock_on_cancel
AFTER UPDATE OF status ON public.orders
FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.orders_restock_on_cancel();