import type { Metadata } from "next";
import Link from "next/link";
import { formatProgramDate, getProgramDates, getRunwayProgramDetails } from "@/data/program";
import { getRequestAccess } from "@/data/request-access";
import { getExistingAccountApplication } from "@/server/application-store.mjs";
import { getPortfolioDefaults } from "@/server/portfolio-defaults";
import { listProfileMedia } from "@/server/profile-media";
import { getCurrentAccount } from "@/server/session";
import { applicationDirections } from "../application-directions";
import { ApplicationForm, ExistingApplicationReceipt } from "./application-form";
import { programApplicationHref, programTargets } from "./program-target";
import { RequestAccessNotice } from "./request-access-notice";
import { submitApplication } from "./submit-application";
import "./apply.css";

export const metadata: Metadata = {
  title: "Заявки и запись | Runway Models",
  description: "Выберите показ, съёмку, кастинг или курс Runway Models.",
};

export default async function ApplyPage({ searchParams }: PageProps<"/apply">) {
  const [{ direction, event, mode }, account] = await Promise.all([searchParams, getCurrentAccount()]);
  const eventRequested = event !== undefined;
  const program = typeof event === "string" ? getRunwayProgramDetails(event) : undefined;
  const dates = program ? getProgramDates(program) : undefined;
  const targets = program ? programTargets(program) : [];
  const eligible = targets.filter((target) => getRequestAccess(account, target.access) === "allowed");
  const programSelection = mode === undefined
    ? (eligible.length === 1 ? eligible[0] : targets.length === 1 ? targets[0] : undefined)
    : targets.find((target) => target.mode === mode);
  const category = eventRequested
    ? undefined
    : applicationDirections.find((option) => option.id === direction);
  const selected = programSelection ?? category;
  const directions = applicationDirections.filter((option) =>
    !account || option === selected || getRequestAccess(account, option.access) === "allowed",
  );
  const offeredTargets = targets.filter((target) => !account || target === programSelection || eligible.includes(target));
  const existing = account && selected
    ? getExistingAccountApplication(account.id, selected.targetId, selected.kind)
    : null;
  const access = selected ? getRequestAccess(account, selected.access) : "role-required";
  const accepting = !program || program.applicationStatus === "open";
  const formAccount = accepting && access === "allowed" && !existing ? account : null;
  const portfolioAccount = selected?.access === "model" && selected.kind === "application" ? formAccount : null;
  const photos = portfolioAccount ? listProfileMedia(portfolioAccount.id).photos : [];
  const defaults = portfolioAccount ? getPortfolioDefaults(portfolioAccount, photos) : null;
  const profile = formAccount ? {
    name: formAccount.name,
    email: formAccount.email,
    portfolio: defaults ? {
      bio: defaults.bio,
      photos: photos.map(({ id, src }) => ({ id, src })),
      photoIds: defaults.photoIds,
    } : undefined,
  } : undefined;
  const returnTo = program && programSelection
    ? programApplicationHref(program.id, programSelection.mode)
    : category ? `/apply?direction=${category.id}` : "/apply";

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
              {account ? "Здесь собраны направления, доступные вашему аккаунту." :
                "Выберите направление, чтобы узнать, с какой ролью можно подать заявку или записаться."}
              {" "}Формы по конкретным событиям доступны из программы.
            </p>
            <section className="runway-apply-directions" aria-labelledby="direction-title">
              <h2 id="direction-title">Выберите направление</h2>
              <nav className="runway-apply-options" aria-labelledby="direction-title">
                {directions.map((option) => (
                  <Link
                    key={option.id}
                    href={{ pathname: "/apply", query: { direction: option.id } }}
                    aria-current={option === selected ? "page" : undefined}
                  >
                    {option.label}
                  </Link>
                ))}
                {getRequestAccess(account, "model-inquiry") === "allowed" && <Link href="/">Запрос по модели</Link>}
              </nav>
            </section>
          </>
        )}

        {program && (offeredTargets.length > 1 || (!programSelection && offeredTargets.length > 0)) && (
          <section className="runway-apply-directions" aria-labelledby="participation-title">
            <h2 id="participation-title">Варианты участия</h2>
            <nav className="runway-apply-options" aria-labelledby="participation-title">
              {offeredTargets.map((target) => (
                <Link
                  key={target.mode}
                  href={programApplicationHref(program.id, target.mode)}
                  aria-current={target === programSelection ? "page" : undefined}
                >
                  {target.label}
                </Link>
              ))}
            </nav>
          </section>
        )}

        {selected ? (
          <section className="runway-apply-details" aria-labelledby="destination-title">
            <div className="runway-apply-destination">
              <p className="runway-label">
                {program && "Демо · "}
                {programSelection?.mode === "viewer" ? "Запись зрителя" :
                  programSelection?.mode === "model" ? "Заявка модели" :
                  selected.kind === "registration" ? "Запись на курс" : "Общий запрос"}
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
            {existing ? (
              <ExistingApplicationReceipt application={existing} kind={selected.kind} />
            ) : !accepting ? (
              <p className="runway-apply-hint">Сейчас приём закрыт.</p>
            ) : access !== "allowed" ? (
              <RequestAccessNotice access={access} requiredRole={selected.access} returnTo={returnTo} />
            ) : profile && (
              <ApplicationForm
                key={`${selected.targetId}:${selected.kind}:${formAccount?.id}`}
                kind={selected.kind}
                demo={Boolean(program)}
                profile={profile}
                submitAction={submitApplication.bind(null, selected.targetId, selected.kind)}
              />
            )}
          </section>
        ) : (
          <p className="runway-apply-hint">
            {eventRequested ? (program && offeredTargets.length > 0
              ? `Выберите вариант участия в мероприятии «${program.title}».`
              : "Для этого мероприятия нет доступной формы.") : "Выберите направление, чтобы открыть форму."}
          </p>
        )}
      </div>
    </main>
  );
}
