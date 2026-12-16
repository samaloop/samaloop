import { reply, staffClient } from "@/app/api/_lib/dashboard-access";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const db = await staffClient(true);
  if (db instanceof Response) return db;
  const { data, error } = await db.from("users").select("uid,name,email")
    .eq("id", params.id).eq("role", "admin").not("uid", "is", null).maybeSingle();
  if (error) return reply({ error: "Data admin belum bisa dimuat." }, 503);
  if (!data) return reply({ error: "Akun admin tidak ditemukan." }, 404);
  return reply({ data: [data] });
}
