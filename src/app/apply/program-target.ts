import type { ActiveRunwayProgramEntry } from "@/data/program";

export type ApplicationKind = "registration" | "application" | "inquiry";

export function programTarget(event: ActiveRunwayProgramEntry) {
  const kind: ApplicationKind = event.section === "shows" ? "registration" : "application";
  return {
    targetId: event.id,
    destination: event.title,
    description: event.description,
    recipient: "Команда Runway Models",
    kind,
  };
}
