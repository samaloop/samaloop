import { NextRequest } from "next/server";
import { reply, staffClient } from "@/app/api/_lib/dashboard-access";

const pageSize = 20;

export async function GET(request: NextRequest) {
  const kind = request.nextUrl.searchParams.get("kind");
  if (kind !== "coaches" && kind !== "public-users") {
    return reply({ error: "Jenis akun tidak valid." }, 400);
  }

  const db = await staffClient(true);
  if (db instanceof Response) return db;

  const page = Number(request.nextUrl.searchParams.get("page") ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / pageSize)) {
    return reply({ error: "Nomor halaman tidak valid." }, 400);
  }
  const search = (request.nextUrl.searchParams.get("search") ?? "").trim();
  if (search.length > 100) return reply({ error: "Pencarian nama terlalu panjang." }, 400);

  const isCoach = kind === "coaches";
  const view = isCoach ? "dashboard_coach_account_directory" : "dashboard_public_account_directory";
  const fields = isCoach ? "id,name,email,phone,campaign_active" : "id,name,email,phone,gender,registered_at";
  const first = (page - 1) * pageSize;
  let query = db.from(view).select(fields, { count: "exact" });
  if (search) query = query.ilike("name", `%${search.replace(/[\\%_*]/g, "\\$&")}%`);
  if (!isCoach) query = query.order("registered_at", { ascending: false, nullsFirst: false });
  const { data, count, error } = await query.order("name").order("id").range(first, first + pageSize - 1);

  if (error) {
    console.error("Dashboard account directory failed", { kind, code: error.code });
    return reply({ error: error.code === "42P01" || error.code === "PGRST205"
      ? "Daftar akun belum tersedia. Terapkan migrasi direktori akun Supabase."
      : "Daftar akun belum bisa dimuat. Coba lagi." }, 503);
  }

  return reply({ rows: data, total: count ?? 0, pageSize });
}
