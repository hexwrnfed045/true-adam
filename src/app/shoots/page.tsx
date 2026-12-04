import type { Metadata } from "next";
import { connection } from "next/server";
import { getToday } from "@/data/events";
import EventsExplorer from "@/components/events/EventsExplorer";
import { listProgramEvents } from "@/lib/server/program";

export const metadata: Metadata = { title: "Съёмки", description: "Editorial, fashion и коммерческие проекты. Найдите следующую историю для своего портфолио." };

export default async function ShootsPage() {
  await connection();
  const shoots = listProgramEvents().filter(event => event.type === "Съёмка");
  return <EventsExplorer events={shoots} today={getToday()} catalog="shoots" />;
}
