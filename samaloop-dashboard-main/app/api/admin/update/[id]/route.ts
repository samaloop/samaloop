import { NextRequest } from "next/server";
import { hasDashboardOrigin, reply, staffClient } from "@/app/api/_lib/dashboard-access";

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  if (!hasDashboardOrigin(request)) return reply({ error: "Asal permintaan tidak valid." }, 403);
  const db = await staffClient(true);
  if (db instanceof Response) return db;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!name || !email) return reply({ error: "Isi nama dan email admin." }, 400);

  const { data: admin, error: lookupError } = await db.from("users").select("uid")
    .eq("id", params.id).eq("role", "admin").maybeSingle();
  if (lookupError) return reply({ error: "Data admin belum bisa dimuat." }, 503);
  if (!admin?.uid) return reply({ error: "Akun admin tidak ditemukan." }, 404);

  const password = typeof body.password === "string" && body.password ? body.password : undefined;
  const { error: authError } = await db.auth.admin.updateUserById(admin.uid, { email, ...(password && { password }) });
  if (authError) return reply({ error: authError.message }, authError.status ?? 503);
  const { error } = await db.from("users").update({ name, email }).eq("id", params.id).eq("role", "admin");
  if (error) return reply({ error: "Data profil admin belum bisa disimpan." }, 503);
  return reply({ message: "Admin berhasil diperbarui." });
}
