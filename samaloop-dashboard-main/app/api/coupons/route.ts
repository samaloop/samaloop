import { NextRequest } from "next/server";
import { hasDashboardOrigin, reply, staffClient } from "@/app/api/_lib/dashboard-access";
import { couponScopes } from "@/app/user/coupons/model";

const couponColumns = "id,code,discount_percent,starts_at,ends_at,coach_id,coach_scope,campaign_id,max_uses,max_uses_per_account,active";
const pageSize = 25;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const db = await staffClient();
  if (db instanceof Response) return db;

  const page = Number(request.nextUrl.searchParams.get("page") ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / pageSize)) {
    return reply({ error: "Nomor halaman tidak valid." }, 400);
  }
  const search = (request.nextUrl.searchParams.get("search") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{0,40}$/.test(search)) return reply({ error: "Pencarian kode tidak valid." }, 400);

  const first = (page - 1) * pageSize;
  const couponsQuery = db.from("booking_coupons").select(couponColumns, { count: "exact" })
    .is("deleted_at", null).order("code").range(first, first + pageSize - 1);

  const [coupons, campaigns, coaches] = await Promise.all([
    search ? couponsQuery.like("code", `%${search.replaceAll("_", "\\_")}%`) : couponsQuery,
    db.from("booking_coupon_campaigns").select("id,name,max_uses_per_coach").order("name"),
    db.from("profiles").select("id,name,status").order("name").order("id"),
  ]);
  const error = coupons.error || campaigns.error || coaches.error;
  if (error) {
    console.error("Coupon settings load failed", { code: error.code });
    return reply({ error: "Pengaturan kupon belum bisa dimuat. Pastikan migrasi kupon sudah diterapkan." }, 503);
  }

  return reply({
    coupons: coupons.data,
    campaigns: campaigns.data,
    coaches: coaches.data,
    pageCount: Math.max(1, Math.ceil((coupons.count ?? 0) / pageSize)),
  });
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2147483647;
}

function timestamp(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value ? date : null;
}

function mutationError(error: { code: string }, duplicateMessage: string) {
  if (error.code === "23505") return reply({ error: duplicateMessage }, 409);
  if (error.code === "23503") return reply({ error: "Coach atau campaign yang dipilih sudah tidak tersedia." }, 409);
  if (error.code === "23514") return reply({ error: "Periksa kembali pengaturan yang diisi." }, 400);
  console.error("Coupon settings save failed", { code: error.code });
  return reply({ error: "Perubahan belum bisa disimpan. Coba lagi." }, 503);
}

export async function POST(request: NextRequest) {
  if (!hasDashboardOrigin(request)) {
    return reply({ error: "Asal permintaan tidak valid." }, 403);
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return reply({ error: "Format permintaan tidak valid." }, 415);
  }

  const db = await staffClient();
  if (db instanceof Response) return db;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" ||
    (body.id !== undefined && (typeof body.id !== "string" || !uuid.test(body.id)))) {
    return reply({ error: "Data pengaturan tidak valid." }, 400);
  }
  const id: string | undefined = body.id;

  if (body.resource === "campaign") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || !isPositiveInteger(body.max_uses_per_coach)) {
      return reply({ error: "Isi nama campaign dan kuota per coach minimal 1." }, 400);
    }
    const fields = { name, max_uses_per_coach: body.max_uses_per_coach };
    const change = id
      ? db.from("booking_coupon_campaigns").update(fields).eq("id", id)
      : db.from("booking_coupon_campaigns").insert(fields);
    const { data, error } = await change.select("id").maybeSingle();
    if (error) return mutationError(error, "Nama campaign sudah dipakai.");
    return data ? reply({ ok: true }) : reply({ error: "Campaign tidak ditemukan." }, 404);
  }

  if (body.resource !== "coupon" || !Array.isArray(body.codes) ||
    body.codes.length === 0 || (id && body.codes.length !== 1) ||
    !body.codes.every((code: unknown) => typeof code === "string" && /^[A-Z0-9_-]{3,40}$/.test(code))) {
    return reply({ error: "Isi kode kupon dengan 3–40 huruf kapital, angka, garis bawah, atau tanda hubung." }, 400);
  }
  const codes: string[] = body.codes;
  if (new Set(codes).size !== codes.length) return reply({ error: "Ada kode yang ditulis lebih dari sekali." }, 400);

  const startsAt = timestamp(body.starts_at);
  const endsAt = timestamp(body.ends_at);
  if (!startsAt || !endsAt || endsAt <= startsAt) {
    return reply({ error: "Waktu berakhir harus setelah waktu mulai." }, 400);
  }
  if (!isPositiveInteger(body.discount_percent) || body.discount_percent > 100 ||
    (body.max_uses !== null && !isPositiveInteger(body.max_uses)) ||
    !isPositiveInteger(body.max_uses_per_account) || typeof body.active !== "boolean" ||
    typeof body.coach_scope !== "string" || !Object.hasOwn(couponScopes, body.coach_scope) ||
    (body.coach_id !== null && (typeof body.coach_id !== "string" || !uuid.test(body.coach_id))) ||
    (body.campaign_id !== null && (typeof body.campaign_id !== "string" || !uuid.test(body.campaign_id)))) {
    return reply({ error: "Periksa diskon, batas pemakaian, dan pengaturan coach." }, 400);
  }

  const fields = {
    discount_percent: body.discount_percent,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    max_uses: body.max_uses,
    max_uses_per_account: body.max_uses_per_account,
    active: body.active,
    coach_id: body.coach_id,
    coach_scope: body.coach_scope,
    campaign_id: body.campaign_id,
  };
  const change = id
    ? db.from("booking_coupons").update({ ...fields, code: codes[0] }).eq("id", id).is("deleted_at", null)
    : db.from("booking_coupons").insert(codes.map(code => ({ ...fields, code })));
  const { data, error } = await change.select("id");
  if (error) return mutationError(error, "Kode kupon sudah dipakai. Periksa daftar kode dan simpan lagi.");
  return data.length ? reply({ ok: true }) : reply({ error: "Kupon tidak ditemukan." }, 404);
}

export async function DELETE(request: NextRequest) {
  if (!hasDashboardOrigin(request)) return reply({ error: "Asal permintaan tidak valid." }, 403);
  const db = await staffClient();
  if (db instanceof Response) return db;

  const id = request.nextUrl.searchParams.get("id");
  if (!id || !uuid.test(id)) return reply({ error: "ID kupon tidak valid." }, 400);

  const { data, error } = await db.from("booking_coupons")
    .update({ active: false, deleted_at: new Date().toISOString() }).eq("id", id).is("deleted_at", null)
    .select("id").maybeSingle();
  if (error) {
    console.error("Coupon removal failed", { code: error.code });
    return reply({ error: "Kupon belum bisa dihapus. Coba lagi." }, 503);
  }
  return data ? reply({ ok: true }) : reply({ error: "Kupon tidak ditemukan atau sudah dihapus." }, 404);
}
