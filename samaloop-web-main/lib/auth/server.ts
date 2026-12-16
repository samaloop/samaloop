import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authCookieOptions, authCookieAttributes } from "./config";

export function createAuthClient(fetcher?: typeof fetch) {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      ...(fetcher && { global: { fetch: fetcher } }),
      cookieOptions: authCookieOptions,
      cookies: {
        getAll: () => store.getAll(),
        setAll: values => {
          // Server Components cannot write cookies. Middleware refreshes their session.
          try { values.forEach(({ name, value, options }) => store.set(name, value, { ...options, ...authCookieAttributes })); }
          catch { /* Read-only Server Component cookie store. */ }
        },
      },
    },
  );
}
