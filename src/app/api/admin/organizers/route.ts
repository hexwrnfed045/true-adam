import { requireAdmin } from "@/lib/server/auth";
import { ApiFailure, assertOrigin, handle, json, rateLimit, readJson } from "@/lib/server/http";
import { listEventAssignments, updateEventAssignment } from "@/lib/server/organizers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9-]{1,100}$/i.test(value);
}

export function GET(request: Request) {
  return handle(() => {
    requireAdmin(request);
    return json(listEventAssignments());
  });
}

export function PUT(request: Request) {
  return handle(async () => {
    requireAdmin(request);
    assertOrigin(request);
    const { eventId, organizerId, expectedOrganizerId } = await readJson(request, 2048);
    const admin = requireAdmin(request);
    rateLimit(`organizer-assignment:${admin.id}`, 60, 60_000);
    if (!isValidId(eventId) || !(organizerId === null || isValidId(organizerId)) ||
      !(expectedOrganizerId === null || isValidId(expectedOrganizerId))) {
      throw new ApiFailure(422, "Укажите событие и назначенного организатора.");
    }
    return json(updateEventAssignment(admin.id, eventId, organizerId, expectedOrganizerId));
  });
}
