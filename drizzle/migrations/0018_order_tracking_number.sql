ALTER TABLE public.orders ADD COLUMN tracking_number text;
ALTER TABLE public.orders ADD CONSTRAINT orders_tracking_number_length CHECK (tracking_number IS NULL OR length(tracking_number) <= 200);
COMMENT ON COLUMN public.orders.tracking_number IS 'Optional shipment tracking reference entered by staff admins.';