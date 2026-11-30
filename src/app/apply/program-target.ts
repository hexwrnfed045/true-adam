import type { ActiveRunwayProgramEntry } from "@/data/program";
import type { RequestAccess } from "@/data/request-access";

export type ApplicationKind = "registration" | "application" | "inquiry";
export type ProgramApplicationMode = "viewer" | "model";

type ProgramTarget = {
  targetId: string;
  destination: string;
  description: string;
  recipient: string;
  kind: ApplicationKind;
  mode: ProgramApplicationMode;
  access: RequestAccess;
  label: string;
};

export function programTargets(
  event: Pick<ActiveRunwayProgramEntry, "id" | "title" | "description" | "section" | "acceptsModels">,
): ProgramTarget[] {
  const target = {
    targetId: event.id,
    destination: event.title,
    description: event.description,
    recipient: "Организатор мероприятия",
  };
  const targets: ProgramTarget[] = [];
  if (event.section === "shows") {
    targets.push({ ...target, kind: "registration", mode: "viewer", access: "viewer", label: "Записаться зрителем" });
  }
  if (event.section !== "shows" || event.acceptsModels) {
    targets.push({ ...target, kind: "application", mode: "model", access: "model", label: "Подать заявку модели" });
  }
  return targets;
}

export function programApplicationHref(eventId: string, mode?: ProgramApplicationMode) {
  const query = new URLSearchParams({ event: eventId });
  if (mode) query.set("mode", mode);
  return `/apply?${query}`;
}
