import { requireAdmin } from "@/lib/server/auth";
import { communityOverview, listAudit, listContent, listReports, moderateCommunity } from "@/lib/server/community";
import { ApiFailure, assertOrigin, handle, json, readJson } from "@/lib/server/http";

export function GET(request: Request) {
  return handle(() => {
    requireAdmin(request);
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page"));
    switch (query.get("section") ?? "overview") {
      case "overview": return json(communityOverview());
      case "reports": return json(listReports(page, query));
      case "content": return json(listContent(page, query));
      case "audit": return json(listAudit(page, query));
      default: throw new ApiFailure(400, "Неизвестный раздел админ-панели.");
    }
  });
}

export function PATCH(request: Request) {
  return handle(async () => {
    const admin = requireAdmin(request);
    assertOrigin(request);
    moderateCommunity(admin.id, await readJson(request));
    return json({ ok: true });
  });
}
