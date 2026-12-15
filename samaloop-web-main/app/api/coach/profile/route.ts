import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/auth/admin";
import { authOrigin, privateJson } from "@/lib/auth/request";
import { parseCoachChanges } from "@/lib/coach/changes";
import { coachIdentity } from "@/lib/coach/server";

export const runtime = "nodejs";
const maxPhotoSize = 4 * 1024 * 1024;

export async function PATCH(request: NextRequest) {
  if (request.headers.get("origin") !== authOrigin(request)) return privateJson({ error: "INVALID_ORIGIN" }, 403);
  const contentType = request.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;")) return privateJson({ error: "INVALID_REQUEST" }, 415);
  const maxBodySize = maxPhotoSize + 128 * 1024;
  if (Number(request.headers.get("content-length") || 0) > maxBodySize) return privateJson({ error: "PHOTO_TOO_LARGE" }, 413);

  try {
    const identity = await coachIdentity();
    if (!identity) return privateJson({ error: "AUTH_REQUIRED" }, 401);
    if (!identity.profileId) return privateJson({ error: "COACH_REQUIRED" }, 403);

    let form: FormData;
    let changes;
    try {
      // Bound the size even when the sender omits Content-Length.
      const chunks: Uint8Array[] = [];
      let length = 0;
      const reader = request.body?.getReader();
      if (!reader) return privateJson({ error: "INVALID_REQUEST" }, 400);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > maxBodySize) {
          await reader.cancel();
          return privateJson({ error: "PHOTO_TOO_LARGE" }, 413);
        }
        chunks.push(value);
      }
      form = await new Response(Buffer.concat(chunks), { headers: { "content-type": contentType } }).formData();
      const payload = form.get("changes");
      if (typeof payload !== "string") return privateJson({ error: "INVALID_COACH_PROFILE" }, 400);
      changes = parseCoachChanges(JSON.parse(payload));
    } catch (error) {
      return privateJson({ error: error instanceof Error && error.message === "TOO_MANY_SPECIALITIES" ? error.message : "INVALID_COACH_PROFILE" }, 400);
    }

    const admin = createAdminClient();
    const bucket = admin.storage.from("coachs");
    let path = "";
    const photo = form.get("photo");
    if (photo !== null) {
      if (typeof photo === "string" || !photo.size || !["image/jpeg", "image/png", "image/webp"].includes(photo.type)) {
        return privateJson({ error: "INVALID_PHOTO" }, 400);
      }
      if (photo.size > maxPhotoSize) return privateJson({ error: "PHOTO_TOO_LARGE" }, 413);
      let image: Buffer;
      try {
        const input = sharp(Buffer.from(await photo.arrayBuffer()), { limitInputPixels: 25_000_000 });
        const metadata = await input.metadata();
        if (!["jpeg", "png", "webp"].includes(metadata.format ?? "")) return privateJson({ error: "INVALID_PHOTO" }, 400);
        image = await input.rotate().resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      } catch {
        return privateJson({ error: "INVALID_PHOTO" }, 400);
      }
      path = `self-service/${identity.profileId}/${randomUUID()}.jpg`;
      const { error } = await bucket.upload(path, image, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) return privateJson({ error: "PHOTO_UPLOAD_FAILED" }, 502);
      changes.photo = bucket.getPublicUrl(path).data.publicUrl;
    }
    if (!Object.keys(changes).length) return privateJson({ success: true });

    const saved = await admin.rpc("save_coach_profile", { p_user: identity.user.id, p_changes: changes });
    if (saved.error) {
      // Only remove an upload when PostgreSQL returned a definite rollback.
      if (path && /^[0-9A-Z]{5}$/.test(saved.error.code)) await bucket.remove([path]);
      const error = saved.error.message === "TOO_MANY_SPECIALITIES" ? "TOO_MANY_SPECIALITIES"
        : saved.error.code === "23503" ? "INVALID_COACH_PROFILE" : "PROFILE_SAVE_FAILED";
      return privateJson({ error }, error === "PROFILE_SAVE_FAILED" ? 503 : 400);
    }
    return privateJson({ success: true, photo: changes.photo });
  } catch {
    return privateJson({ error: "PROFILE_SAVE_FAILED" }, 503);
  }
}
