import { getEventStatus, getToday, type RunwayEvent } from "@/data/events";
import type { ApplicationType } from "@/types/api";
import type { AssignmentDashboard, OrganizerEvent, OrganizerOption } from "@/types/organizer";
import { assertActiveAdmin, requireUser, userById } from "./auth";
import { database, transaction } from "./db";
import { ApiFailure } from "./http";
import { findProgramEvent, listProgramEvents } from "./program";

type Assignment = { event_id: string; organizer_id: string };

export function requireOrganizer(request: Request) {
  const user = requireUser(request);
  if (user.role !== "organizer") throw new ApiFailure(403, "Кабинет доступен организаторам.");
  return user;
}

export function canReviewEvent(event: RunwayEvent, today = getToday()) {
  const status = getEventStatus(event, today);
  return status !== "Отменено" && status !== "Завершено";
}

export function findOrganizerEvent(organizerId: string, targetId: string | null, type: ApplicationType) {
  if (!targetId || (type !== "model" && type !== "viewer")) return;
  const assignment = database().prepare(`
    SELECT 1 FROM event_organizers
    JOIN users ON users.id = event_organizers.organizer_id
    WHERE event_id = ? AND organizer_id = ? AND users.role = 'organizer' AND users.is_blocked = 0
  `).get(targetId, organizerId);
  if (assignment) return findProgramEvent(targetId);
}

export function listOrganizerEvents(organizerId: string): OrganizerEvent[] {
  const rows = database().prepare(`
    SELECT event_id FROM event_organizers
    JOIN users ON users.id = event_organizers.organizer_id
    WHERE organizer_id = ? AND users.role = 'organizer' AND users.is_blocked = 0
  `).all(organizerId) as Pick<Assignment, "event_id">[];
  const activeIds = new Set(rows.map(({ event_id }) => event_id));
  const today = getToday();
  return listProgramEvents().filter(({ id }) => activeIds.has(id))
    .map(event => ({ id: event.id, title: event.title, date: event.date, reviewOpen: canReviewEvent(event, today) }))
    .sort((left, right) => left.date.localeCompare(right.date) || left.title.localeCompare(right.title, "ru"));
}

export function listEventAssignments(): AssignmentDashboard {
  const db = database();
  const assignments = new Map((db.prepare("SELECT event_id, organizer_id FROM event_organizers").all() as Assignment[])
    .map(row => [row.event_id, row.organizer_id]));
  const organizers = (db.prepare(`
    SELECT id, name, email FROM users WHERE role = 'organizer' AND is_blocked = 0
  `).all() as OrganizerOption[]).sort((left, right) => left.name.localeCompare(right.name, "ru") || left.email.localeCompare(right.email));
  const events = listProgramEvents().map(({ id, title, date }) => ({ id, title, date, organizerId: assignments.get(id) ?? null }))
    .sort((left, right) => left.date.localeCompare(right.date) || left.title.localeCompare(right.title, "ru"));
  return { events, organizers };
}

export function updateEventAssignment(actorId: string, eventId: string, organizerId: string | null, expectedOrganizerId: string | null) {
  return transaction(() => {
    assertActiveAdmin(actorId);
    const event = findProgramEvent(eventId);
    if (!event) throw new ApiFailure(404, "Событие недоступно для назначения.");

    const db = database();
    const previous = (db.prepare("SELECT organizer_id FROM event_organizers WHERE event_id = ?")
      .get(eventId) as Pick<Assignment, "organizer_id"> | undefined)?.organizer_id ?? null;
    if (previous !== expectedOrganizerId) throw new ApiFailure(409, "Назначение уже изменилось. Обновите список событий.");
    if (organizerId) {
      const organizer = userById(organizerId);
      if (organizer?.role !== "organizer" || organizer.is_blocked) {
        throw new ApiFailure(422, "Выберите активный аккаунт организатора.");
      }
    }
    if (previous === organizerId) return listEventAssignments();

    if (organizerId) {
      db.prepare(`
        INSERT INTO event_organizers(event_id, organizer_id) VALUES (?, ?)
        ON CONFLICT(event_id) DO UPDATE SET organizer_id = excluded.organizer_id
      `).run(eventId, organizerId);
    } else {
      db.prepare("DELETE FROM event_organizers WHERE event_id = ?").run(eventId);
    }
    const action = organizerId ? "event.organizer.assigned" : "event.organizer.unassigned";
    db.prepare("INSERT INTO audit_log(actor_id,action,target_id,at,details) VALUES(?,?,?,?,?)")
      .run(actorId, action, eventId, new Date().toISOString(), JSON.stringify({ event: event.title, previous, organizerId }));
    return listEventAssignments();
  });
}
