import "server-only";

export function turnstileEnabled() {
  return Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
}

export function readTurnstileToken(value: unknown) {
  return typeof value === "string" && value.length > 0 && value.length <= 2048 ? value : undefined;
}

export async function verifyTurnstile(token: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return false;
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok && (await response.json()).success === true;
  } catch {
    return false;
  }
}

// Supabase consumes its own tokens in native mode. Coach code email always uses Siteverify.
export async function checkTurnstile(value: unknown, native = process.env.TURNSTILE_SUPABASE_AUTH === "true") {
  const token = readTurnstileToken(value);
  if (!turnstileEnabled() && !native) return { allowed: true };
  if (!token) return { allowed: false };
  if (native) return { allowed: true, captchaToken: token };
  return { allowed: await verifyTurnstile(token) };
}
