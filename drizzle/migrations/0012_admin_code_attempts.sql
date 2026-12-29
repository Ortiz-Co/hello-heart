CREATE TABLE public.admin_code_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_code_attempts TO service_role;
ALTER TABLE public.admin_code_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX admin_code_attempts_created_idx ON public.admin_code_attempts (created_at);