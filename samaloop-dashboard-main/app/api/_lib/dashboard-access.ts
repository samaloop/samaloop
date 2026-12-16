import { createRouteHandlerClient } from "@supabase/auth-helpers-nextjs";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function staffClient(adminOnly = false) {
  const session = createRouteHandlerClient({ cookies });
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (!user) {
    return reply({ error: authError?.name === "AuthRetryableFetchError" ? "Sesi admin belum bisa diperiksa." : "Masuk kembali untuk melanjutkan." },
      authError?.name === "AuthRetryableFetchError" ? 503 : 401);
  }
  const { data, error } = await session.rpc("is_samaloop_dashboard_staff");
  if (error) return reply({ error: "Akses admin belum bisa diperiksa." }, 503);
  if (data !== true) return reply({ error: "Menu ini hanya dapat diakses staf dashboard." }, 403);

  if (adminOnly) {
    const { data: account, error: roleError } = await session.from("users")
      .select("role").eq("uid", user.id).maybeSingle();
    if (roleError) return reply({ error: "Role admin belum bisa diperiksa." }, 503);
    if (account?.role !== "admin") return reply({ error: "Halaman ini hanya dapat diakses akun dengan role admin." }, 403);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return reply({ error: "Koneksi database dashboard belum dikonfigurasi." }, 503);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function hasDashboardOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? request.nextUrl.host;
  return origin === `https://${host}` || origin === `http://${host}`;
}
