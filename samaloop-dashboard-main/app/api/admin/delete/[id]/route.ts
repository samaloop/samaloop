import { NextRequest } from "next/server";
import { hasDashboardOrigin, reply, staffClient } from "@/app/api/_lib/dashboard-access";

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  if (!hasDashboardOrigin(request)) return reply({ error: "Asal permintaan tidak valid." }, 403);
  const db = await staffClient(true);
  if (db instanceof Response) return db;

  const { data: admin, error: lookupError } = await db.from("users").select("uid")
    .eq("id", params.id).eq("role", "admin").maybeSingle();
  if (lookupError) return reply({ error: "Data admin belum bisa dimuat." }, 503);
  if (!admin?.uid) return reply({ error: "Akun admin tidak ditemukan." }, 404);

  const { error } = await db.auth.admin.deleteUser(admin.uid);
  if (error) return reply({ error: error.message }, error.status ?? 503);
  return reply({ message: "Admin berhasil dihapus." });
}
