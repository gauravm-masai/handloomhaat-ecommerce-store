import { NextResponse, type NextRequest } from "next/server";

/**
 * Maintenance mode. While MAINTENANCE_MODE is "on", every page answers 503 with the plain
 * maintenance page. It reads only environment settings, never the database, so it works
 * when the database is down. Retry-After is sent only if MAINTENANCE_RETRY_AFTER_SECONDS is
 * set to a reliable number of seconds; otherwise no reopening time is promised.
 */
export function proxy(request: NextRequest) {
  if (process.env.MAINTENANCE_MODE !== "on") return NextResponse.next();

  const wait = Number(process.env.MAINTENANCE_RETRY_AFTER_SECONDS);
  const headers = new Headers({ "Cache-Control": "no-store" });
  if (Number.isInteger(wait) && wait > 0) headers.set("Retry-After", String(wait));

  // Calls from the browser get a plain 503 rather than a page, so nothing half-runs.
  if (request.nextUrl.pathname.startsWith("/api/")) return new NextResponse(null, { status: 503, headers });
  return NextResponse.rewrite(new URL("/maintenance", request.url), { status: 503, headers });
}

export const config = {
  // Pictures, scripts and the maintenance page itself stay reachable.
  matcher: ["/((?!_next/static|_next/image|brand/|favicon.ico|maintenance|api/timer).*)"],
};
