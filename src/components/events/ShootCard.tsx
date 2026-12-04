import Image from "next/image";
import Link from "next/link";
import { formatEventDate, getEventStatus, type RunwayEvent } from "@/data/events";
import { EventReportLink } from "./EventReportLink";
import { eventDetailHref } from "./event-query";

export default function ShootCard({ shoot, today, returnTo }: {
  shoot: RunwayEvent;
  today: string;
  returnTo: string;
}) {
  const status = getEventStatus(shoot, today);
  const available = status === "Открыт набор";
  const details = eventDetailHref(shoot.id, returnTo);
  const notice = status === "Завершено" ? "Съёмка уже состоялась." :
    status === "Отменено" ? "Проект отменён." : "Приём новых заявок завершён.";
  return (
    <article className="shoot-project row g-4 g-lg-5">
      <div className="col-md-6">
        <Link href={details} className="shoot-project-photo image-wrap" aria-label={`${shoot.title} — условия съёмки`}>
          <Image src={shoot.image} alt={`Визуальная концепция съёмки ${shoot.title}`} fill sizes="(max-width: 767px) 100vw, 50vw" />
          <span className="tag">{shoot.type}</span>
        </Link>
      </div>
      <div className="col-md-6 shoot-project-info">
        <div className="d-flex justify-content-between align-items-center gap-3">
          <p className="eyebrow">{shoot.city}</p>
          <span className="tag">{status === "Закрыто" ? "Приём закрыт" : status}</span>
        </div>
        <h2>{shoot.title}</h2>
        <p>{shoot.description}</p>
        <dl className="shoot-facts">
          <div><dt>Съёмка</dt><dd><time dateTime={`${shoot.date}T${shoot.time}:00+05:00`}>{formatEventDate(shoot.date)} · {shoot.time}</time></dd></div>
          <div><dt>Локация</dt><dd>{shoot.venue}</dd></div>
          <div><dt>Команда</dt><dd>{shoot.organizer}</dd></div>
          <div><dt>Заявки до</dt><dd><time dateTime={shoot.deadline}>{formatEventDate(shoot.deadline)}</time>, включительно</dd></div>
        </dl>
        <div className="d-flex flex-wrap align-items-center gap-3">
          {available && <Link href={`/casting?event=${encodeURIComponent(shoot.id)}`} className="button button-dark">Подать заявку ↗</Link>}
          <Link href={details} className="text-link">Условия проекта ↗</Link>
          <EventReportLink id={shoot.id} title={shoot.title} />
        </div>
        {!available && <p className="muted event-small-note">{notice}</p>}
      </div>
    </article>
  );
}
