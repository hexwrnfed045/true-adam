import Link from "next/link";
import { connection } from "next/server";
import {
  formatProgramDate,
  getProgram,
  getProgramDates,
  programSections,
  type ActiveRunwayProgramEntry,
  type ProgramSection,
  type ProgramStatus,
} from "@/data/program";
import "./program-page.css";

const statusLabels: Record<ProgramStatus, string> = {
  open: "Приём заявок",
  ongoing: "Идёт сейчас",
  upcoming: "Предстоит",
  completed: "Завершено",
};

export function ProgramStatusBadge({ status }: { status: ProgramStatus }) {
  return <span className="runway-program-status" data-status={status}>{statusLabels[status]}</span>;
}

function ProgramDates({ entry }: { entry: ActiveRunwayProgramEntry }) {
  const { startsOn, endsOn, opensOn, closesOn } = getProgramDates(entry);
  return (
    <div className="runway-program-dates">
      {startsOn && (
        <time dateTime={startsOn}>{formatProgramDate(startsOn, endsOn)}</time>
      )}
      {!entry.canApply && opensOn && (
        <span>Приём с <time dateTime={opensOn}>{formatProgramDate(opensOn)}</time></span>
      )}
      <span>Приём до <time dateTime={closesOn}>{formatProgramDate(closesOn)}</time></span>
    </div>
  );
}

function ProgramCard({ entry }: { entry: ActiveRunwayProgramEntry }) {
  return (
    <li>
      <article className="runway-program-card">
        <div className="runway-program-card-meta">
          <ProgramStatusBadge status={entry.status} />
          <ProgramDates entry={entry} />
          <p className="runway-program-place">{entry.location}</p>
        </div>

        <div className="runway-program-card-body">
          <h2>{entry.title}</h2>
          <p>{entry.description}</p>
          <ul className="runway-program-conditions">
            {entry.conditions.map((condition) => <li key={condition}>{condition}</li>)}
          </ul>
        </div>

        <div className="runway-program-card-actions">
          <Link className="runway-program-action" href={`/events/${entry.id}`}>
            Подробнее <span aria-hidden="true">↗</span>
            <span className="sr-only"> о событии «{entry.title}»</span>
          </Link>
          {entry.canApply && (
            <Link className="runway-program-action runway-program-action-primary" href={{ pathname: "/apply", query: { event: entry.id } }}>
              {entry.application.label}
            </Link>
          )}
        </div>
      </article>
    </li>
  );
}

export async function ProgramPage({ section }: { section: ProgramSection }) {
  await connection();
  const details = programSections[section];
  const entries = getProgram(section);

  return (
    <main className="runway-page runway-program-page">
      <header className="runway-program-hero">
        <h1>{details.title}</h1>
        <p>{details.description}</p>
        <p className="runway-program-note">Вымышленная программа</p>
      </header>

      {entries.length > 0 ? (
        <ul className="runway-program-list" aria-label="Программа">
          {entries.map((entry) => <ProgramCard key={entry.id} entry={entry} />)}
        </ul>
      ) : (
        <div className="runway-program-empty">
          <p>{details.empty}</p>
          <Link
            className="runway-program-action"
            href={{ pathname: "/apply", query: { direction: section } }}
          >
            Оставить контакт <span aria-hidden="true">↗</span>
          </Link>
        </div>
      )}
    </main>
  );
}
