import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eventDetailHref, eventReportHref } from "@/components/events/event-query";
import { events } from "@/data/events";
import { sessionUser } from "@/lib/server/auth";
import { EventReportForm } from "./report-form";
import "./report.css";

export const metadata: Metadata = { title: "Жалоба на событие", robots: { index: false, follow: false } };

export default async function EventReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = events.find(item => item.id === id);
  if (!event) notFound();

  const eventHref = eventDetailHref(event.id);
  const loginHref = `/login/?next=${encodeURIComponent(eventReportHref(event.id))}`;
  if (!sessionUser({ headers: await headers() })) redirect(loginHref);

  return (
    <main id="main-content" className="page-shell event-report-page">
      <Link className="event-report-back" href={eventHref}>← К событию</Link>
      <header className="event-report-heading">
        <h1>Жалоба на событие</h1>
        <p>{event.title}</p>
      </header>
      <EventReportForm eventId={event.id} eventHref={eventHref} loginHref={loginHref} />
    </main>
  );
}
