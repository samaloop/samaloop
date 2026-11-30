import { NextRequest, NextResponse } from "next/server";
export const privateJson = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export function validMutation(request: NextRequest) {
  return request.headers.get("origin") === request.nextUrl.origin && request.headers.get("content-type")?.startsWith("application/json");
}
