import { requireUser } from "@/lib/server/auth";
import { ApiFailure, assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";
import { listNotifications, markNotificationsRead, notificationCount } from "@/lib/server/notifications";

export const runtime = "nodejs";

export function GET(request: Request) {
  return handle(() => {
    const user = requireUser(request);
    const query = new URL(request.url).searchParams;
    if (query.get("count") === "1") return json(notificationCount(user.id));
    const rawCursor = query.get("before");
    const before = rawCursor === null ? null : Number(rawCursor);
    if (before !== null && (!Number.isSafeInteger(before) || before < 1)) {
      throw new ApiFailure(422, "Не удалось открыть следующую страницу уведомлений.");
    }
    return json(listNotifications(user.id, before));
  });
}

export function PATCH(request: Request) {
  return handle(async () => {
    assertOrigin(request);
    const { id, expectedUserId } = await readJson(request, 2048);
    const user = requireUser(request);
    if (expectedUserId !== user.id) throw new ApiFailure(409, "Аккаунт изменился. Обновите страницу.");
    if (id !== "all" && (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)) {
      throw new ApiFailure(422, "Выберите уведомление.");
    }
    rateLimit(`notification-read:${user.id}`, 120, 60_000);
    return json(markNotificationsRead(user.id, id));
  });
}
