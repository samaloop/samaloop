export const AUTH_COOKIE_NAME = "samaloop-auth";
export const POLICY_VERSION = "2026-11-03";
export const PASSWORD_MIN_LENGTH = 15;
export const authCookieAttributes = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export const authCookieOptions = { ...authCookieAttributes, name: AUTH_COOKIE_NAME };

// Return paths are restricted to this application, including encoded variants.
export function safeReturnPath(value: string | null | undefined, fallback = "/search") {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  try {
    const decoded = decodeURIComponent(value);
    if (/[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith("//")) return fallback;
    const url = new URL(value, "https://samaloop.invalid");
    if (url.origin !== "https://samaloop.invalid" || /^\/(?:en\/|id\/)?(?:auth|api|login|coach-login|register|register-coach|reset-password|forgot-password)(?:\/|$)/.test(url.pathname)) return fallback;
    return url.pathname + url.search + url.hash;
  } catch { return fallback; }
}
