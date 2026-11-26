import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccountRequestForEdit } from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";
import "../../profile.css";

export const metadata: Metadata = { title: "Моя заявка | Runway Models" };
const date = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeZone: "Asia/Oral" });

export default async function SubmittedRequest({ params }: { params: Promise<{ id: string }> }) {
  const account = await getCurrentAccount();
  if (!account) notFound();
  const { id } = await params;
  const request = getAccountRequestForEdit(account.id, id);
  if (!request) notFound();
  const { portfolio } = request;
  return (
    <main className="account-editor runway-page portfolio-receipt">
      <Link className="account-back" href="/profile?tab=requests">← Мои заявки</Link>
      <p className="account-kicker">
        {request.kind === "model-inquiry" ? "Запрос по модели" : "Заявка"} · <time dateTime={request.createdAt}>{date.format(new Date(request.createdAt))}</time>
      </p>
      <h1>{request.title}</h1>
      <h2>{request.name}</h2>
      <p className="request-contact">{request.email}</p>
      {request.message && <p className="account-intro account-bio">{request.message}</p>}
      {portfolio?.bio && <p className="account-intro account-bio">{portfolio.bio}</p>}
      {portfolio && portfolio.photos.length > 0 && (
        <div className="account-grid" aria-label="Отправленные фотографии">
          {portfolio.photos.map((photo, index) => (
            <a key={photo.id} href={photo.src} target="_blank" rel="noopener" className="account-photo"
              aria-label={`Открыть отправленный кадр ${index + 1} в новой вкладке`}>
              <Image src={photo.src} fill sizes="(min-width: 46rem) 14rem, 30vw" unoptimized alt={`Кадр ${index + 1}`} />
            </a>
          ))}
        </div>
      )}
      <div className="request-receipt-actions">
        <Link className="account-button" href={`/profile/requests/${id}/edit`}>Редактировать</Link>
        <span>Номер обращения {id}</span>
      </div>
    </main>
  );
}
