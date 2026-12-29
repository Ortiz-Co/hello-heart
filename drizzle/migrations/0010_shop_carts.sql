CREATE TABLE public.shop_carts (
  team_member_id uuid PRIMARY KEY REFERENCES public.team_members(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  items jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shop_carts_client_id_idx ON public.shop_carts (client_id);
CREATE INDEX shop_carts_event_id_idx ON public.shop_carts (event_id);
-- Reached only by the shop's server code after the access-code check.
GRANT ALL ON public.shop_carts TO service_role;
ALTER TABLE public.shop_carts ENABLE ROW LEVEL SECURITY;