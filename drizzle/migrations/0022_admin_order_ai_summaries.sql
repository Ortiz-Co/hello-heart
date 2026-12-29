CREATE TABLE public.order_ai_summaries (
 order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
 source_hash text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','complete','failed')),
 summary text,
 error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(order_id,source_hash)
);
GRANT SELECT ON public.order_ai_summaries TO authenticated;
GRANT ALL ON public.order_ai_summaries TO service_role;
ALTER TABLE public.order_ai_summaries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read their companies order summaries" ON public.order_ai_summaries FOR SELECT TO authenticated USING (order_id IN (SELECT o.id FROM public.orders o WHERE o.client_id IN (SELECT public.admin_client_ids())));