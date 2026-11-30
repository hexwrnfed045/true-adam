import type { Course } from "@/data/courses";
import type { RunwayEvent } from "@/data/events";

export type ProgramRecord = (
  { kind: "event"; data: RunwayEvent }
  | { kind: "course"; data: Course }
) & { archived: boolean; updatedAt: string | null };

export type ProgramKind = ProgramRecord["kind"];
