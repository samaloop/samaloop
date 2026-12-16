import "server-only";
import { createClient } from "@supabase/supabase-js";
export function createAdminClient(fetcher?: typeof fetch) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Server database credentials are unavailable");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(fetcher && { global: { fetch: fetcher } }),
  });
}
