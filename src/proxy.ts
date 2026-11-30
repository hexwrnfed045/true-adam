import { NextResponse, type NextRequest } from "next/server";
import { canModerate } from "@/lib/roles";
import { sessionUser } from "@/lib/server/auth";
import { json } from "@/lib/server/http";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const api = path.startsWith("/api/");
  const applications = /^\/api\/admin\/applications(?:\/|$)/.test(path);
  const user = sessionUser(request);
  if (user && (user.role === "admin" || ((!api || applications) && canModerate(user.role)))) return NextResponse.next();
  if (api) return json({ error: "Недостаточно прав." }, 403);

  return new NextResponse(`<!doctype html><html lang="ru"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width"><title>Доступ запрещён | Runway Models</title></head>
    <body><main><h1>Доступ запрещён</h1><p>Этот раздел доступен администраторам и модераторам.</p>
    <p><a href="/">На главную</a></p></main></body></html>`, {
    status: 403,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
  });
}

export const config = { matcher: ["/admin/:path*", "/api/admin/:path*"] };
