CREATE TABLE public.admin_access_code (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  code text NOT NULL CHECK (code ~ '^[0-9]{4}$'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_access_code TO authenticated;
GRANT ALL ON public.admin_access_code TO service_role;
ALTER TABLE public.admin_access_code ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage the admin code" ON public.admin_access_code FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- (access code removed)