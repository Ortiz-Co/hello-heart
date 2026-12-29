CREATE TABLE public.client_shop_codes (
  client_id uuid PRIMARY KEY REFERENCES public.clients(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[0-9]{4}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_shop_codes TO authenticated;
GRANT ALL ON public.client_shop_codes TO service_role;
ALTER TABLE public.client_shop_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage shop codes" ON public.client_shop_codes FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- (access code removed)

-- The shop's catalog, event and ordering functions are now reached only by the server after the code check.
REVOKE EXECUTE ON FUNCTION public.shop_catalog(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.shop_event(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.shop_place_order(uuid, uuid, uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shop_catalog(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.shop_event(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.shop_place_order(uuid, uuid, uuid, text, text, jsonb) TO service_role;