import { NextRequest, NextResponse } from "next/server";
import { getAccountForSessionToken, sessionCookie } from "@/server/session";

export function proxy(request: NextRequest) {
  const account = getAccountForSessionToken(request.cookies.get(sessionCookie)?.value);
  if (account?.role === "admin") return NextResponse.next();

  const headers = { "Cache-Control": "private, no-store" };
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Доступ разрешён только администраторам." }, { status: 403, headers });
  }

  return new NextResponse(`<!doctype html><html lang="ru"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width"><meta name="robots" content="noindex">
    <title>Доступ запрещён · Runway Models</title>
    <main><h1>Доступ запрещён</h1><p>Админ-панель доступна только администраторам.</p>
    <p><a href="/">На главную</a></p></main></html>`, {
    status: 403,
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
  });
}

export const config = { matcher: ["/admin/:path*", "/api/admin/:path*"] };
