"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ProfilePhotoUploader } from "@/app/profile/media-form";
import { PortfolioSelection } from "@/components/portfolio-selection";
import type { ApplicationKind } from "./program-target";
import type { ApplicationState } from "./submit-application";

type ExistingApplication = { id: string; hasPortfolio: boolean };

type ApplicationFormProps = {
  kind: ApplicationKind;
  demo?: boolean;
  existing?: ExistingApplication | null;
  profile?: {
    name: string;
    email: string;
    bio: string;
    photos: readonly { id: string; src: string }[];
    photoIds: readonly string[];
  };
  returnTo?: string;
  submitAction: (state: ApplicationState, formData: FormData) => Promise<ApplicationState>;
};

const formCopy = {
  registration: { title: "Оформить запись", submit: "Отправить запись", success: "Запись получена." },
  application: { title: "Подать заявку", submit: "Отправить заявку", success: "Заявка получена." },
  inquiry: { title: "Оставить контакт", submit: "Отправить контакт", success: "Контакт сохранён." },
};

export function ExistingApplicationReceipt({ application }: { application: ExistingApplication }) {
  return (
    <aside className="runway-apply-form runway-apply-existing">
      <h3>Вы уже отправили заявку</h3>
      <p>Номер обращения <span className="runway-apply-receipt">{application.id}</span></p>
      <Link
        className="runway-apply-request-link"
        href={`/profile/requests/${encodeURIComponent(application.id)}`}
      >
        Открыть отправленную заявку
      </Link>
    </aside>
  );
}

export function ApplicationForm({ kind, demo, existing, profile, returnTo, submitAction }: ApplicationFormProps) {
  const [state, formAction, pending] = useActionState(submitAction, { status: "idle" });
  const [name, setName] = useState(profile?.name ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [photoIds, setPhotoIds] = useState<string[]>(() => [...(profile?.photoIds ?? [])]);
  const [attach, setAttach] = useState(
    kind === "application" && Boolean(profile?.bio.trim() || profile?.photoIds.length),
  );
  const copy = formCopy[kind];
  const saved = state.status === "saved";
  const signedIn = Boolean(profile || existing || (saved && state.account));
  const locked = pending || saved;
  const selectedPhotos = profile?.photos.filter(({ id }) => photoIds.includes(id)).map(({ id }) => id) ?? [];
  const emptyAttachment = attach && !bio.trim() && selectedPhotos.length === 0;

  if (existing && !pending && !saved) {
    return <ExistingApplicationReceipt application={existing} />;
  }

  return (
    <form
      className="runway-apply-form"
      aria-labelledby="form-title destination-title"
      aria-describedby="form-help"
      action={formAction}
    >
      <h3 id="form-title">{copy.title}</h3>
      <p id="form-help">
        {signedIn ? (demo ? "Пробный отклик сохранится в вашем личном кабинете." :
          "Проверьте контакты для отклика перед отправкой.") :
          (demo ? "Для тестовой заявки используйте вымышленные контактные данные." :
            "Укажите адрес, по которому с вами сможет связаться команда.")}
      </p>
      {!signedIn && returnTo && (
        <p className="runway-apply-signin">
          Чтобы приложить портфолио,{" "}
          <Link href={{ pathname: "/login", query: { returnTo } }}>войдите</Link>
          {" "}или{" "}
          <Link href={{ pathname: "/register", query: { returnTo } }}>зарегистрируйтесь</Link>.
        </p>
      )}
      {profile && <input type="hidden" name="accountForm" value="yes" />}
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
      {profile && (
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
              {profile.photos.length ? (
                <div className="runway-apply-photo-picker">
                  <PortfolioSelection photos={profile.photos} selectedIds={selectedPhotos} onChange={setPhotoIds} disabled={locked} />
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
            {state.account && <Link className="runway-apply-request-link" href="/profile?tab=requests">Мои заявки</Link>}
          </>
        )}
      </div>
    </form>
  );
}
