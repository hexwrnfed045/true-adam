import type { Metadata } from "next";
import Link from "next/link";
import { formatProgramDate, getProgramDates, getRunwayProgramEntry } from "@/data/program";
import { getExistingAccountApplication } from "@/server/application-store.mjs";
import { getPortfolioDefaults } from "@/server/portfolio-defaults";
import { listProfileMedia } from "@/server/profile-media";
import { getCurrentAccount } from "@/server/session";
import { applicationDirections } from "../application-directions";
import { ApplicationForm, ExistingApplicationReceipt } from "./application-form";
import { programTarget } from "./program-target";
import { submitApplication } from "./submit-application";
import "./apply.css";

export const metadata: Metadata = {
  title: "Заявки и запись | Runway Models",
  description: "Выберите показ, съёмку, кастинг или курс Runway Models.",
};

export default async function ApplyPage({ searchParams }: PageProps<"/apply">) {
  const { direction, event } = await searchParams;
  const eventRequested = event !== undefined;
  const program = typeof event === "string" ? getRunwayProgramEntry(event) : undefined;
  const dates = program ? getProgramDates(program) : undefined;
  const category = eventRequested ? undefined : applicationDirections.find((option) => option.id === direction);
  const selected = program ? programTarget(program) : category;
  const targetId = selected?.targetId ?? (typeof event === "string" ? event : undefined);
  const account = targetId ? await getCurrentAccount() : null;
  const existing = account && targetId ? getExistingAccountApplication(account.id, targetId) : null;
  const canSubmit = selected && (!program || program.canApply);
  const formAccount = canSubmit && !existing ? account : null;
  const photos = formAccount ? listProfileMedia(formAccount.id).photos : [];
  const defaults = formAccount ? getPortfolioDefaults(formAccount, photos) : null;
  const profile = formAccount && defaults ? {
    name: formAccount.name,
    email: formAccount.email,
    bio: defaults.bio,
    photos: photos.map(({ id, src }) => ({ id, src })),
    photoIds: defaults.photoIds,
  } : undefined;
  const returnTo = program ? `/apply?event=${encodeURIComponent(program.id)}`
    : category ? `/apply?direction=${category.id}` : undefined;
  const existingReceipt = existing ? <ExistingApplicationReceipt application={existing} /> : null;

  return (
    <main className="runway-page">
      <div className="runway-apply-content">
        <p className="runway-apply-back">
          <Link href={program ? `/${program.section}` : "/"}>{program ? "← К программе" : "← К моделям"}</Link>
        </p>
        <h1 className="runway-apply-title">Заявки и запись</h1>
        {!eventRequested && (
          <>
            <p className="runway-apply-intro">
              Оставьте контакт команде <strong>Runway Models</strong> по показам, съёмкам или кастингам.
              Формы по конкретным событиям доступны из программы.
            </p>
            <section className="runway-apply-directions" aria-labelledby="direction-title">
              <h2 id="direction-title">Выберите направление</h2>
              <nav className="runway-apply-options" aria-labelledby="direction-title">
                {applicationDirections.map((option) => (
                  <Link
                    key={option.id}
                    href={{ pathname: "/apply", query: { direction: option.id } }}
                    aria-current={option === selected ? "page" : undefined}
                  >
                    {option.label}
                  </Link>
                ))}
              </nav>
            </section>
          </>
        )}

        {selected ? (
          <section className="runway-apply-details" aria-labelledby="destination-title">
            <div className="runway-apply-destination">
              <p className="runway-label">
                {program ? "Вымышленное мероприятие" :
                  selected.kind === "registration" ? "Запись" : selected.kind === "inquiry" ? "Общий запрос" : "Заявка на участие"}
              </p>
              <h2 id="destination-title">{selected.destination}</h2>
              <p>{selected.description}</p>
              <dl>
                <dt>Кто рассматривает</dt>
                <dd>{selected.recipient}</dd>
                {program && (
                  <>
                    <dt className="mt-3">Место</dt>
                    <dd>{program.location}</dd>
                  </>
                )}
                {dates?.startsOn && (
                  <>
                    <dt className="mt-3">Дата мероприятия</dt>
                    <dd><time dateTime={dates.startsOn}>{formatProgramDate(dates.startsOn, dates.endsOn)}</time></dd>
                  </>
                )}
                {dates?.opensOn && (
                  <>
                    <dt className="mt-3">Начало приёма</dt>
                    <dd><time dateTime={dates.opensOn}>{formatProgramDate(dates.opensOn)}</time></dd>
                  </>
                )}
                {dates && (
                  <>
                    <dt className="mt-3">Последний день приёма</dt>
                    <dd><time dateTime={dates.closesOn}>{formatProgramDate(dates.closesOn)}</time></dd>
                  </>
                )}
              </dl>
              {program?.conditions.length ? (
                <ul className="mt-4 list-disc space-y-1 ps-4 text-sm">
                  {program.conditions.map((condition) => <li key={condition}>{condition}</li>)}
                </ul>
              ) : null}
              {program && (
                <Link className="runway-apply-event-link" href={`/events/${encodeURIComponent(program.id)}`}>
                  Подробнее о событии <span aria-hidden="true">↗</span>
                </Link>
              )}
            </div>
            {canSubmit ? (
              <ApplicationForm
                key={`${selected.targetId}:${account?.id ?? "guest"}`}
                kind={selected.kind}
                demo={Boolean(program)}
                existing={existing}
                profile={profile}
                returnTo={returnTo}
                submitAction={submitApplication.bind(null, selected.targetId)}
              />
            ) : existingReceipt ?? <p className="runway-apply-hint">Сейчас приём заявок закрыт.</p>}
          </section>
        ) : (
          existingReceipt ?? <p className="runway-apply-hint">
            {eventRequested ? "Это мероприятие недоступно или уже завершилось." :
              "Выберите направление, чтобы открыть форму."}
          </p>
        )}
      </div>
    </main>
  );
}
