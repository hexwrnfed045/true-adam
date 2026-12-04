import { requireUser } from "@/lib/server/auth";
import { database, transaction } from "@/lib/server/db";
import { ApiFailure, assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";
import { findProgramEvent } from "@/lib/server/program";
import type { EventFavoritesResponse } from "@/types/event-favorites";

export const runtime = "nodejs";

function readFavorites(userId: string): EventFavoritesResponse {
  const rows = database().prepare(`
    SELECT event_id AS id FROM event_favorites
    WHERE user_id = ? ORDER BY saved_at DESC, event_id
  `).all(userId) as { id: string }[];
  const favorites = rows.map(({ id }) => {
    const event = findProgramEvent(id);
    return { id, event: event ? { title: event.title, date: event.date, city: event.city } : null };
  });
  return { favorites, userId };
}

export function GET(request: Request) {
  return handle(() => json(readFavorites(requireUser(request).id)));
}

export function PUT(request: Request) {
  return handle(async () => {
    assertOrigin(request);
    const { id, saved, expectedUserId } = await readJson(request, 2048);
    const user = requireUser(request);
    if (expectedUserId !== user.id) throw new ApiFailure(409, "Аккаунт изменился. Обновите страницу.");
    if (typeof id !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 100 || typeof saved !== "boolean") {
      throw new ApiFailure(422, "Выберите событие из программы.");
    }
    return transaction(() => {
      if (requireUser(request).id !== user.id) throw new ApiFailure(409, "Аккаунт изменился. Обновите страницу.");
      rateLimit(`event-favorite:${user.id}`, 120, 60_000);
      const db = database();
      if (saved) {
        if (!findProgramEvent(id)) throw new ApiFailure(404, "Событие недоступно.");
        db.prepare(`
          INSERT INTO event_favorites(user_id,event_id,saved_at) VALUES(?,?,?)
          ON CONFLICT(user_id,event_id) DO NOTHING
        `).run(user.id, id, new Date().toISOString());
      } else {
        db.prepare("DELETE FROM event_favorites WHERE user_id=? AND event_id=?").run(user.id, id);
      }
      return json(readFavorites(user.id));
    });
  });
}
