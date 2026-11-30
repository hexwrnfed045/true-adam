import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getRunwayProgramDetails } from "@/data/program";
import { getCurrentAccount } from "@/server/session";
import { EventReportForm } from "./report-form";
import "./report.css";

export const metadata: Metadata = {
  title: "Жалоба на событие | Runway Models",
  robots: { index: false, follow: false },
};

export default async function EventReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = getRunwayProgramDetails(id);
  if (!event) notFound();

  const eventHref = `/events/${event.id}`;
  const loginHref = `/login?${new URLSearchParams({ returnTo: `${eventHref}/report` })}`;
  if (!(await getCurrentAccount())) redirect(loginHref);

  return (
    <main className="runway-page runway-event-report-page">
      <Link className="runway-event-report-back" href={eventHref}>← К событию</Link>
      <header className="runway-event-report-header">
        <h1>Жалоба на событие</h1>
        <p>{event.title}</p>
      </header>
      <EventReportForm eventId={event.id} eventHref={eventHref} loginHref={loginHref} />
    </main>
  );
}
