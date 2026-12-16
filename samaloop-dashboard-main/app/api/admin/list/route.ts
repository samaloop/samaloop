import { NextRequest } from "next/server";
import { reply, staffClient } from "@/app/api/_lib/dashboard-access";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const db = await staffClient(true);
  if (db instanceof Response) return db;

  const limit = 10;
  const page = Number(request.nextUrl.searchParams.get("page") ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / limit)) {
    return reply({ error: "Nomor halaman tidak valid." }, 400);
  }
  const first = (page - 1) * limit;
  const { data, count, error } = await db.from("users").select("id,uid,name,email", { count: "exact" })
    .eq("role", "admin").not("uid", "is", null)
    .order("created_at", { ascending: false, nullsFirst: false }).order("id")
    .range(first, first + limit - 1);
  if (error) return reply({ error: "Daftar admin belum bisa dimuat." }, 503);
  return reply({ data, count, pageTotal: Math.ceil((count ?? 0) / limit), limit });
}
