import { sessionUser } from "@/lib/server/auth";
import { ApiFailure, handle } from "@/lib/server/http";
import { readPortfolioPhoto } from "@/lib/server/portfolios";

export const runtime = "nodejs";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await params;
    const photo = readPortfolioPhoto(id, sessionUser(request)?.id ?? null);
    if (!photo) throw new ApiFailure(404, "Фотография не найдена.");
    return new Response(new Uint8Array(photo), { headers: {
      "Content-Type": "image/jpeg", "Content-Length": String(photo.length),
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  });
}
