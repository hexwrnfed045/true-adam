import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRunwayProgramDetails, programSections } from "@/data/program";
import { listOrganizerApplications, listOrganizerEvents } from "@/server/application-store.mjs";
import { getRequestStatusLabel, getRequestTypeLabel } from "../requests/request-labels";
import { getOrganizerAccount } from "./account";
import "../profile.css";
import "./organizer.css";

export const metadata: Metadata = { title: "Входящие заявки | Runway Models" };

const date = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Oral",
});

export default async function OrganizerPage() {
  const account = await getOrganizerAccount();
  if (!account) notFound();

  const events = listOrganizerEvents(account.id);
  const requests = listOrganizerApplications(account.id);
  const byEvent = Map.groupBy(requests, (request) => request.targetId);

  return (
    <main className="account-editor organizer-page runway-page">
      <Link className="account-back" href="/profile">← Мой профиль</Link>
      <header className="organizer-heading">
        <h1>Входящие заявки</h1>
        <p>Заявки моделей и записи зрителей на ваши мероприятия.</p>
      </header>

      {events.length === 0 ? (
        <div className="account-empty">
          <h2>За вами пока нет мероприятий</h2>
          <p>Обратитесь к администратору проекта, чтобы закрепить мероприятие за вашим аккаунтом.</p>
        </div>
      ) : events.map((eventId) => {
        const event = getRunwayProgramDetails(eventId);
        const eventRequests = byEvent.get(eventId) ?? [];
        const headingId = `organizer-event-${eventId}`;
        const pendingCount = eventRequests.filter(({ status }) => status === "submitted").length;

        return (
          <section className="organizer-event" key={eventId} aria-labelledby={headingId}>
            <header className="organizer-event-heading">
              <h2 id={headingId}>{event?.title ?? eventRequests[0]?.title ?? eventId}</h2>
              <div className="organizer-event-meta">
                {event && <span>{programSections[event.section].title} · {event.location}</span>}
                <span>Всего {eventRequests.length}</span>
                <span>Ожидают решения {pendingCount}</span>
              </div>
            </header>
            {eventRequests.length === 0 ? (
              <p className="organizer-event-empty">По этому мероприятию пока нет заявок.</p>
            ) : (
              <ul className="organizer-requests">
                {eventRequests.map((request) => (
                  <li className="organizer-request" key={request.id}>
                    <div>
                      <p className="organizer-request-meta">
                        {getRequestTypeLabel(request)} · <time dateTime={request.createdAt}>
                          {date.format(new Date(request.createdAt))}
                        </time>
                      </p>
                      <h3>{request.name}</h3>
                      <p className="account-request-status">
                        {request.status === "submitted" ? "Ожидает решения" : getRequestStatusLabel(request.kind, request.status)}
                      </p>
                    </div>
                    <Link className="account-button" href={`/profile/organizer/requests/${encodeURIComponent(request.id)}`}>
                      Открыть заявку<span className="sr-only"> {request.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </main>
  );
}
