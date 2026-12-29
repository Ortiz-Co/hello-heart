import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Access = {
  is_admin: boolean;
  client_id: string | null;
  client_name: string | null;
  email: string;
  group_id: string | null;
  group_name: string | null;
};

export async function fetchAccess(): Promise<Access> {
  const { data, error } = await supabase.rpc("my_access");
  if (error) throw error;
  return data as unknown as Access;
}

export const accessQuery = () =>
  queryOptions({ queryKey: ["access"], queryFn: fetchAccess, staleTime: 60_000 });
