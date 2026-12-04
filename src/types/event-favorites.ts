import type { RunwayEvent } from "@/data/events";

export type SavedEvent = {
  id: string;
  event: Pick<RunwayEvent, "title" | "date" | "city"> | null;
};

export type EventFavoritesResponse = { userId: string; favorites: SavedEvent[] };
