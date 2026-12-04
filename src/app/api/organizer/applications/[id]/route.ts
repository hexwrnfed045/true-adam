import { reviewApplication } from "@/lib/server/applications";
import { ApiFailure, assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";
import { requireOrganizer } from "@/lib/server/organizers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    requireOrganizer(request);
    assertOrigin(request);
    const { id } = await context.params;
    const { status, note, expectedUpdatedAt } = await readJson(request, 8192);
    const organizer = requireOrganizer(request);
    rateLimit(`organizer-review:${organizer.id}`, 60, 60_000);
    if (status !== "accepted" && status !== "rejected") {
      throw new ApiFailure(422, "Решение должно принять или отклонить заявку.");
    }
    if (typeof expectedUpdatedAt !== "string" || !expectedUpdatedAt) {
      throw new ApiFailure(409, "Обновите анкету перед рассмотрением.");
    }
    const reviewNote = typeof note === "string" ? note.trim() : "";
    if (reviewNote.length > 2000) throw new ApiFailure(422, "Примечание — не более 2000 символов.");
    return json({ application: reviewApplication(organizer, id, status, reviewNote, expectedUpdatedAt) });
  });
}
