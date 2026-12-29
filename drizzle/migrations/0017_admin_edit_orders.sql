ALTER TABLE public.orders ADD COLUMN edit_revision integer NOT NULL DEFAULT 0;
CREATE FUNCTION public.bump_order_edit_revision() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.edit_revision := OLD.edit_revision + 1; RETURN NEW; END $$;
CREATE TRIGGER orders_edit_revision BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.bump_order_edit_revision();
CREATE FUNCTION public.admin_edit_order(p_order_id uuid, p_revision integer, p_details jsonb, p_lines jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders%ROWTYPE; l record; r record; old_qty bigint; new_qty bigint; delta bigint; stock integer; product_name text; product_active boolean; new_line_count integer := 0;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Only admins can edit orders.'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=p_order_id FOR UPDATE;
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
REVOKE ALL ON FUNCTION public.admin_edit_order(uuid,integer,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_edit_order(uuid,integer,jsonb,jsonb) TO authenticated;
COMMENT ON FUNCTION public.admin_edit_order(uuid,integer,jsonb,jsonb) IS 'Admin-only atomic editing of order snapshots and line quantities; keeps stock in sync and rejects stale saves.';