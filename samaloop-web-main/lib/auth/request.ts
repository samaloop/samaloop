import { NextRequest, NextResponse } from "next/server";

export const privateJson = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export function authOrigin(request: NextRequest) {
  const configuredOrigin = process.env.AUTH_SITE_ORIGIN?.trim();
  if (!configuredOrigin) return request.nextUrl.origin;

  const url = new URL(configuredOrigin);
  if (!/^https?:$/.test(url.protocol) || (configuredOrigin !== url.origin && configuredOrigin !== `${url.origin}/`)) {
    throw new Error("AUTH_SITE_ORIGIN must be an HTTP(S) origin");
  }
  return url.origin;
}

export function validMutation(request: NextRequest) {
  return request.headers.get("origin") === authOrigin(request) && request.headers.get("content-type")?.startsWith("application/json");
}
