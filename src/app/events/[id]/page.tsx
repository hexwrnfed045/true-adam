import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { programApplicationHref, programTargets } from "@/app/apply/program-target";
import { ProgramReportLink, ProgramStatusBadge } from "@/components/program-page";
import { formatProgramDate, getProgramDates, getRunwayProgramDetails } from "@/data/program";
import { getRequestAccess, requestAccessMessages } from "@/data/request-access";
import { getCurrentAccount } from "@/server/session";
import "./event.css";

type EventPageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { id } = await params;
  const entry = getRunwayProgramDetails(id);
  return { title: entry ? `${entry.title} | Runway Models` : "Мероприятие | Runway Models" };
}

export default async function EventPage({ params }: EventPageProps) {
  const [{ id }, account] = await Promise.all([params, getCurrentAccount()]);
  const entry = getRunwayProgramDetails(id);
  if (!entry) notFound();

  const { details, applicationStatus } = entry;
  const { closesOn, opensOn } = getProgramDates(entry);
  const targets = programTargets(entry);
  const offered = targets.filter(({ access }) => !account || getRequestAccess(account, access) === "allowed");
  const singleTarget = offered[0] ?? targets[0];
  const show = entry.section === "shows";
  const terms = [
    { label: show ? "Вход" : "Гонорар", description: details.payment },
    { label: "Материалы", description: details.materials },
    { label: show ? "Как распределяются места" : "Как проходит отбор", description: details.selection },
    { label: "Что подготовить", description: details.bring },
  ];

  return (
    <main className="runway-page runway-program-page runway-event-page">
      <Link href={`/${entry.section}`} className="runway-event-back">← К программе</Link>
      <header className="runway-event-heading">
        <div className="runway-event-meta">
          <p className="runway-label">Вымышленное мероприятие</p>
          <ProgramStatusBadge status={entry.status} />
          <ProgramReportLink eventId={entry.id} title={entry.title} />
        </div>
        <h1>{entry.title}</h1>
        <p>{entry.description}</p>
      </header>

      <div className="runway-event-layout">
        <aside className="runway-event-summary" aria-labelledby="event-entry-heading">
          <h2 id="event-entry-heading">
            {offered.length > 1 ? "Участие и посещение" :
              singleTarget?.mode === "viewer" ? "Запись зрителя" : "Заявка модели"}
          </h2>
          <dl>
            <div><dt>Место</dt><dd>{entry.location}</dd></div>
            <div><dt>Площадка</dt><dd>{details.venue}</dd></div>
            <div><dt>Последний день приёма</dt><dd><time dateTime={closesOn}>{formatProgramDate(closesOn)}</time></dd></div>
          </dl>
          {applicationStatus === "open" && offered.length > 0 ? (
            <div className="flex flex-col items-start gap-2">
              {offered.map((target) => (
                <Link
                  key={target.mode}
                  className="runway-program-action runway-program-action-primary"
                  href={programApplicationHref(entry.id, target.mode)}
                >
                  {target.label} <span aria-hidden="true">↗</span>
                </Link>
              ))}
            </div>
          ) : applicationStatus === "open" && singleTarget ? (
            <p>{requestAccessMessages[singleTarget.access]}</p>
          ) : applicationStatus === "scheduled" && opensOn ? (
            <p>Приём откроется <time dateTime={opensOn}>{formatProgramDate(opensOn)}</time>.</p>
          ) : (
            <p>Приём завершён.</p>
          )}
        </aside>

        <div className="runway-event-content">
          <section aria-labelledby="event-format-heading">
            <h2 id="event-format-heading">Формат</h2>
            <p>{details.format}</p>
          </section>
          <section aria-labelledby="event-schedule-heading">
            <h2 id="event-schedule-heading">Расписание</h2>
            <p className="runway-event-time-note">Местное время Казахстана</p>
            <ol className="runway-event-schedule">
              {details.schedule.map((slot) => (
                <li key={`${slot.date}-${slot.time}`}>
                  <div>
                    <time dateTime={slot.date}>{formatProgramDate(slot.date, slot.endsOn)}</time>
                    <span>{slot.time}</span>
                  </div>
                  <p>{slot.activity}</p>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="event-participants-heading">
            <h2 id="event-participants-heading">Участники</h2>
            <p>{details.participants}</p>
          </section>
          <section aria-labelledby="event-terms-heading">
            <h2 id="event-terms-heading">Условия</h2>
            <dl className="runway-event-terms">
              {terms.map(({ label, description }) => (
                <div key={label}><dt>{label}</dt><dd>{description}</dd></div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </main>
  );
}
