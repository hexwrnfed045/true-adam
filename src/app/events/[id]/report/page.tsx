import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eventDetailHref, eventReportHref } from "@/components/events/event-query";
import { sessionUser } from "@/lib/server/auth";
import { findProgramEvent } from "@/lib/server/program";
import { EventReportForm } from "./report-form";
import "./report.css";

export const metadata: Metadata = { title: "Жалоба на событие", robots: { index: false, follow: false } };

export default async function EventReportPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, requestHeaders] = await Promise.all([params, headers()]);
  const event = findProgramEvent(id);
  if (!event) notFound();

  const eventHref = eventDetailHref(event.id);
  const loginHref = `/login/?next=${encodeURIComponent(eventReportHref(event.id))}`;
  if (!sessionUser({ headers: requestHeaders })) redirect(loginHref);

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
