import { listAdminAudit, listAdminUsers, updateAdminUser } from "@/server/admin-account-store.mjs";
import { adminResponse, json, readJson } from "@/server/community-api";
import {
  deleteCommunityContent, getCommunityStats, isCommunityContentType,
  listCommunityReports, listModeratableContent, resolveCommunityReport,
} from "@/server/community-store.mjs";
import { listMedia, readMedia } from "@/server/profile-media-store.mjs";

function notFound() {
  return json({ error: "Раздел не найден." }, 404);
}

export function GET(request: Request, { params }: RouteContext<"/api/admin/[[...path]]">) {
  return adminResponse(async (adminId) => {
    const path = (await params).path ?? [];
    const [section, id, resource, mediaId] = path;
    if (section === "users" && id && resource === "avatar" && mediaId && path.length === 4) {
      const avatar = listMedia(id).find(({ kind }) => kind === "avatar");
      const media = avatar?.id === mediaId ? readMedia(id, mediaId) : null;
      if (!media) return notFound();
      return new Response(new Uint8Array(media.data), {
        headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
      });
    }
    if (path.length !== 1) return notFound();
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page"));
    switch (section) {
      case "stats": return json(getCommunityStats(adminId));
      case "reports": return json(listCommunityReports(adminId, query.get("status"), page));
      case "content": return json(listModeratableContent(adminId, page));
      case "audit": return json(listAdminAudit(adminId, { page }));
      case "users": {
        const users = listAdminUsers(adminId, {
          search: query.get("q") ?? undefined, role: query.get("role") ?? undefined,
          status: query.get("status") ?? undefined, page,
        });
        const items = users.items.map((user) => {
          const avatar = listMedia(user.id).find(({ kind }) => kind === "avatar");
          return { ...user, avatarUrl: avatar ? `/api/admin/users/${user.id}/avatar/${avatar.id}` : null };
        });
        return json({ ...users, items });
      }
      default: return notFound();
    }
  });
}

export function PATCH(request: Request, { params }: RouteContext<"/api/admin/[[...path]]">) {
  return adminResponse(async (adminId) => {
    const path = (await params).path ?? [];
    const [section, id] = path;
    if (path.length !== 2 || !id || (section !== "users" && section !== "reports")) return notFound();
    const { action, reason } = await readJson(request);
    if (typeof action !== "string") return json({ error: "Неизвестное действие." }, 400);
    if (section === "users") updateAdminUser(adminId, id, { action, reason });
    else resolveCommunityReport(adminId, id, action, reason);
    return json({ ok: true });
  });
}

export function DELETE(_request: Request, { params }: RouteContext<"/api/admin/[[...path]]">) {
  return adminResponse(async (adminId) => {
    const path = (await params).path ?? [];
    const [section, type, id] = path;
    if (path.length !== 3 || section !== "content" || !isCommunityContentType(type) || !id) return notFound();
    deleteCommunityContent(adminId, type, id);
    return json({ ok: true });
  });
}
