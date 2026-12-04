import { listOrganizerApplications } from "@/lib/server/applications";
import { handle, json } from "@/lib/server/http";
import { listOrganizerEvents, requireOrganizer } from "@/lib/server/organizers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handle(() => {
    const organizer = requireOrganizer(request);
    const events = listOrganizerEvents(organizer.id);
    return json({ events, applications: listOrganizerApplications(organizer.id, events.map(event => event.id)) });
  });
}
