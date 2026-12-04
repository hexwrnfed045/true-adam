import type { Application } from "./api";

export type EventSummary = { id: string; title: string; date: string };
export type OrganizerAssignment = EventSummary & { organizerId: string | null };
export type OrganizerOption = { id: string; name: string; email: string };
export type AssignmentDashboard = { events: OrganizerAssignment[]; organizers: OrganizerOption[] };
export type OrganizerEvent = EventSummary & { reviewOpen: boolean };
export type OrganizerDashboard = { events: OrganizerEvent[]; applications: Application[] };
