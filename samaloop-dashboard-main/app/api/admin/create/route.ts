import { NextRequest } from "next/server";
import { hasDashboardOrigin, reply, staffClient } from "@/app/api/_lib/dashboard-access";

export async function POST(request: NextRequest) {
  if (!hasDashboardOrigin(request)) return reply({ error: "Asal permintaan tidak valid." }, 403);
  const db = await staffClient(true);
  if (db instanceof Response) return db;

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = body?.password;
  if (!name || !email || typeof password !== "string" || !password) {
    return reply({ error: "Isi nama, email, dan kata sandi." }, 400);
  }

  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) return reply({ error: error?.message ?? "Akun admin belum bisa dibuat." }, error?.status ?? 503);
  const { error: profileError } = await db.from("users").insert({ uid: data.user.id, name, email, role: "admin" });
  if (profileError) {
    const { error: rollbackError } = await db.auth.admin.deleteUser(data.user.id);
    if (rollbackError) console.error("Admin account rollback failed", { code: rollbackError.code });
    return reply({ error: "Role admin belum bisa disimpan. Periksa daftar akun sebelum mencoba lagi." }, 503);
  }
  return reply({ message: "Admin berhasil dibuat." });
}
