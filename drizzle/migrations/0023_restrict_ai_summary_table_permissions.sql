REVOKE ALL ON TABLE public.order_ai_summaries FROM anon, authenticated;
GRANT SELECT ON TABLE public.order_ai_summaries TO authenticated;
GRANT ALL ON TABLE public.order_ai_summaries TO service_role;