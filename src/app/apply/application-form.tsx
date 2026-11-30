"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ProfilePhotoUploader } from "@/app/profile/media-form";
import { PortfolioSelection } from "@/components/portfolio-selection";
import type { AccountRequestStatus } from "@/server/application-store.mjs";
import type { ApplicationKind } from "./program-target";
import type { ApplicationState } from "./submit-application";

type ExistingApplication = { id: string; status: AccountRequestStatus };

type ApplicationFormProps = {
  kind: ApplicationKind;
  demo?: boolean;
  profile: {
    name: string;
    email: string;
    portfolio?: {
      bio: string;
      photos: readonly { id: string; src: string }[];
      photoIds: readonly string[];
    };
  };
  submitAction: (state: ApplicationState, formData: FormData) => Promise<ApplicationState>;
};

const formCopy = {
  registration: {
    title: "Оформить запись", submit: "Отправить запись", success: "Запись сохранена.",
    submitted: "У вас уже есть запись", withdrawn: "Запись отменена", accepted: "Запись подтверждена",
    rejected: "Запись отклонена", existingLink: "Открыть запись",
  },
  application: {
    title: "Подать заявку", submit: "Отправить заявку", success: "Заявка сохранена.",
    submitted: "Вы уже подали заявку", withdrawn: "Заявка отозвана", accepted: "Заявка принята",
    rejected: "Заявка отклонена", existingLink: "Открыть заявку",
  },
  inquiry: {
    title: "Оставить контакт", submit: "Отправить контакт", success: "Контакт сохранён.",
    submitted: "Вы уже оставили контакт", withdrawn: "Обращение отозвано", accepted: "Обращение принято",
    rejected: "Обращение отклонено", existingLink: "Открыть обращение",
  },
};

export function ExistingApplicationReceipt({
  application,
  kind,
}: { application: ExistingApplication; kind: ApplicationKind }) {
  return (
    <aside className="runway-apply-form runway-apply-existing">
      <h3>{formCopy[kind][application.status]}</h3>
      <p>Номер обращения <span className="runway-apply-receipt">{application.id}</span></p>
      <Link
        className="runway-apply-request-link"
        href={`/profile/requests/${encodeURIComponent(application.id)}`}
      >
        {formCopy[kind].existingLink}
      </Link>
    </aside>
  );
}

export function ApplicationForm({ kind, demo, profile, submitAction }: ApplicationFormProps) {
  const [state, formAction, pending] = useActionState(submitAction, { status: "idle" });
  const { portfolio } = profile;
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [bio, setBio] = useState(portfolio?.bio ?? "");
  const [photoIds, setPhotoIds] = useState<string[]>(() => [...(portfolio?.photoIds ?? [])]);
  const [attach, setAttach] = useState(Boolean(portfolio?.bio.trim() || portfolio?.photoIds.length));
  const copy = formCopy[kind];
  const saved = state.status === "saved";
  const locked = pending || saved;
  const selectedPhotos = portfolio?.photos.filter(({ id }) => photoIds.includes(id)).map(({ id }) => id) ?? [];
  const emptyAttachment = attach && !bio.trim() && selectedPhotos.length === 0;

  return (
    <form
      className="runway-apply-form"
      aria-labelledby="form-title destination-title"
      aria-describedby="form-help"
      action={formAction}
    >
      <h3 id="form-title">{copy.title}</h3>
      <p id="form-help">
        {demo ? "Пробное обращение сохранится в вашем профиле." :
          "Проверьте контакты перед отправкой."}
      </p>
      <label>
        Имя
        <input
          type="text" name="name" autoComplete="given-name" maxLength={100}
          value={name} onChange={(event) => setName(event.target.value)}
          readOnly={locked} required
        />
      </label>
      <label>
        Электронная почта
        <input
          type="email" name="email" autoComplete="email" maxLength={254}
          value={email} onChange={(event) => setEmail(event.target.value)}
          readOnly={locked} required
        />
      </label>
      {portfolio && (
        <div className="runway-apply-portfolio">
          <label className="runway-apply-attach">
            <input
              type="checkbox" name="attachPortfolio" value="yes" checked={attach}
              disabled={locked} onChange={(event) => setAttach(event.target.checked)}
            />
            Приложить портфолио
          </label>
          {attach && (
            <fieldset className="runway-apply-portfolio-fields" disabled={locked}>
              <legend>Портфолио для отклика</legend>
              <p>Правки имени, почты и описания относятся к этому отклику. Выбранные кадры сохранятся вместе с ним.</p>
              <label>
                Описание опыта
                <textarea
                  name="portfolioBio" rows={4} maxLength={1200}
                  value={bio} onChange={(event) => setBio(event.target.value)}
                />
              </label>
              {portfolio.photos.length ? (
                <div className="runway-apply-photo-picker">
                  <PortfolioSelection photos={portfolio.photos} selectedIds={selectedPhotos} onChange={setPhotoIds} disabled={locked} />
                </div>
              ) : <p className="runway-apply-gallery-empty">В портфолио пока нет фотографий.</p>}
              <div className="runway-apply-upload">
                <ProfilePhotoUploader kind="photo" />
                <p>Новый кадр добавится в галерею профиля. После загрузки отметьте его для отклика.</p>
              </div>
              {emptyAttachment && <p className="runway-apply-attachment-hint">Добавьте описание или выберите хотя бы один кадр.</p>}
            </fieldset>
          )}
        </div>
      )}
      <button type="submit" disabled={locked || emptyAttachment}>
        {pending ? "Отправляем…" : saved ? "Отправлено" : copy.submit}
      </button>
      <div className="runway-apply-status" role="status">
        {state.status === "error" && <p>{state.message}</p>}
        {saved && (
          <>
            <p><strong>{demo ? "Тестовое обращение сохранено." : copy.success}</strong></p>
            <p>Номер обращения <span className="runway-apply-receipt">{state.id}</span></p>
            <Link className="runway-apply-request-link" href="/profile?tab=requests">Мои заявки</Link>
          </>
        )}
      </div>
    </form>
  );
}
