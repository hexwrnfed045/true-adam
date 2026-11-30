"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ProfilePhotoUploader } from "@/app/profile/media-form";
import { PortfolioSelection } from "@/components/portfolio-selection";
import type { RequestEditState } from "./actions";

type Photo = { id: string; src: string };

type EditRequestFormProps = {
  request: {
    kind: string;
    name: string;
    email: string;
    message: string | null;
    revision: number;
    portfolio: { bio: string; photos: readonly Photo[] } | null;
  };
  gallery: readonly Photo[];
  defaults?: { bio: string; photoIds: string[] };
  canEditPortfolio: boolean;
  submit: (state: RequestEditState, fields: FormData) => Promise<RequestEditState>;
};

export function EditRequestForm({ request, gallery, defaults, canEditPortfolio, submit }: EditRequestFormProps) {
  const [initial] = useState(request);
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [message, setMessage] = useState(initial.message ?? "");
  const [bio, setBio] = useState(initial.portfolio?.bio ?? defaults?.bio ?? "");
  const [attach, setAttach] = useState(Boolean(initial.portfolio));
  const [retainedPhotoIds, setRetainedPhotoIds] = useState(() => initial.portfolio?.photos.map(({ id }) => id) ?? []);
  const [photoIds, setPhotoIds] = useState<string[]>(defaults?.photoIds ?? []);
  const [state, formAction, pending] = useActionState(submit, { status: "idle" });
  const conflict = state.status === "conflict";
  const snapshotPhotos = initial.portfolio?.photos ?? [];
  const selectedGallery = gallery.filter(({ id }) => photoIds.includes(id)).map(({ id }) => id);
  const emptyPortfolio = attach && !bio.trim() && !retainedPhotoIds.length && !selectedGallery.length;

  return (
    <form className="request-edit-form" aria-labelledby="request-edit-title" action={formAction}>
      <input type="hidden" name="revision" value={initial.revision} />

      <div className="request-edit-contacts">
        <label>
          Имя
          <input
            type="text" name="name" autoComplete="name" maxLength={100}
            value={name} onChange={(event) => setName(event.target.value)}
            readOnly={pending} required
          />
        </label>
        <label>
          Электронная почта
          <input
            type="email" name="email" autoComplete="email" maxLength={254}
            value={email} onChange={(event) => setEmail(event.target.value)}
            readOnly={pending} required
          />
        </label>
      </div>

      {initial.kind === "model-inquiry" ? (
        <label>
          Сообщение
          <textarea
            name="message" rows={5} maxLength={2000}
            value={message} onChange={(event) => setMessage(event.target.value)}
            readOnly={pending} required
          />
        </label>
      ) : canEditPortfolio && (
        <section className="request-edit-portfolio" aria-label="Портфолио">
          <label className="request-edit-attach">
            <input
              type="checkbox" name="attachPortfolio" value="yes" checked={attach}
              disabled={pending} onChange={(event) => setAttach(event.target.checked)}
            />
            Приложить портфолио
          </label>
          {attach && (
            <fieldset className="request-edit-portfolio-fields" disabled={pending}>
              <legend>Портфолио заявки</legend>
              <p>Описание и выбранные кадры сохранятся в этой заявке.</p>
              <label>
                Описание опыта
                <textarea
                  name="portfolioBio" rows={4} maxLength={1200}
                  value={bio} onChange={(event) => setBio(event.target.value)}
                />
              </label>

              {snapshotPhotos.length > 0 && (
                <section className="request-edit-photos" aria-labelledby="request-snapshot-photos-title">
                  <h2 id="request-snapshot-photos-title">Отправленные кадры</h2>
                  <PortfolioSelection
                    photos={snapshotPhotos}
                    selectedIds={retainedPhotoIds}
                    onChange={setRetainedPhotoIds}
                    name="retainedPhotoIds"
                    labelPrefix="Отправленный кадр"
                  />
                </section>
              )}

              <section className="request-edit-photos" aria-labelledby="request-gallery-photos-title">
                <h2 id="request-gallery-photos-title">Фото из профиля</h2>
                {gallery.length > 0 && (
                  <PortfolioSelection photos={gallery} selectedIds={selectedGallery} onChange={setPhotoIds} />
                )}
                <ProfilePhotoUploader kind="photo" />
                <p>Новые фото добавляются в галерею профиля. Отметьте кадр, чтобы приложить его к заявке.</p>
              </section>
              {emptyPortfolio && <p>Добавьте описание или выберите хотя бы один кадр. Чтобы отправить без портфолио, снимите отметку выше.</p>}
            </fieldset>
          )}
        </section>
      )}

      {state.status === "error" && <p className="request-edit-alert" role="alert">{state.message}</p>}
      {conflict && (
        <div className="request-edit-alert" role="alert">
          <p><strong>Заявка уже изменилась.</strong></p>
          <p>Ваши правки остались в форме. Скопируйте их, если хотите перенести в свежую версию.</p>
          <button type="button" className="request-edit-refresh" onClick={() => window.location.reload()}>
            Открыть свежую версию
          </button>
        </div>
      )}

      <div className="request-edit-actions">
        <button className="request-edit-save" type="submit" disabled={pending || conflict || emptyPortfolio}>
          {pending ? "Сохраняем…" : "Сохранить изменения"}
        </button>
        <Link className="request-edit-cancel" href="/profile?tab=requests">Отмена</Link>
      </div>
    </form>
  );
}
