import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOrganizerApplication } from "@/server/application-store.mjs";
import { decideRequest } from "../../actions";
import { getOrganizerAccount } from "../../account";
import { getRequestStatusLabel, getRequestTypeLabel } from "../../../requests/request-labels";
import "../../../profile.css";
import "../../organizer.css";

export const metadata: Metadata = { title: "Заявка на мероприятие | Runway Models" };

const date = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeZone: "Asia/Oral" });

export default async function OrganizerRequestPage({ params, searchParams }: PageProps<"/profile/organizer/requests/[id]">) {
  const account = await getOrganizerAccount();
  if (!account) notFound();

  const [{ id }, { result }] = await Promise.all([params, searchParams]);
  const request = getOrganizerApplication(account.id, id);
  if (!request) notFound();

  const action = decideRequest.bind(null, request.id, request.revision);
  const { portfolio } = request;
  return (
    <main className="account-editor runway-page">
      <Link className="account-back" href="/profile/organizer">← Входящие заявки</Link>
      <header className="organizer-heading">
        <p>
          {getRequestTypeLabel(request)} · <time dateTime={request.createdAt}>{date.format(new Date(request.createdAt))}</time>
        </p>
        <h1>{request.name}</h1>
        <p>{request.title}</p>
        <span className="account-request-status">
          {request.status === "submitted" ? "Ожидает решения" : getRequestStatusLabel(request.kind, request.status)}
        </span>
      </header>
      <p className="request-contact">
        <strong>Почта для связи</strong><br />
        {request.email}
      </p>
      {portfolio && (
        <section className="organizer-portfolio" aria-labelledby="organizer-portfolio-title">
          <h2 id="organizer-portfolio-title">Отправленное портфолио</h2>
          {portfolio.bio && <p className="account-intro account-bio">{portfolio.bio}</p>}
          {portfolio.photos.length > 0 && (
            <div className="account-grid">
              {portfolio.photos.map((photo, index) => {
                const src = `/profile/organizer/requests/${encodeURIComponent(id)}/photos/${encodeURIComponent(photo.id)}`;
                return (
                  <a className="account-photo" key={photo.id} href={src} target="_blank" rel="noopener">
                    <Image src={src} alt={`Кадр ${index + 1}`} fill sizes="(min-width: 46rem) 14rem, 30vw" unoptimized />
                  </a>
                );
              })}
            </div>
          )}
        </section>
      )}
      {result === "saved" && <p role="status">Решение сохранено.</p>}
      {result === "conflict" && <p role="alert">Заявка обновилась. Проверьте её текущий статус.</p>}
      {result === "error" && <p role="alert">Не удалось сохранить решение. Попробуйте ещё раз.</p>}
      {request.status === "submitted" && (
        <form className="organizer-decision-form" action={action}>
          <button className="account-button account-primary" name="decision" value="accepted" type="submit">Принять</button>
          <button className="account-button" name="decision" value="rejected" type="submit">Отклонить</button>
        </form>
      )}
      <p className="organizer-request-number">Номер обращения {request.id}</p>
    </main>
  );
}
