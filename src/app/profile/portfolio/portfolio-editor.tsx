"use client";

import { useActionState, useState } from "react";
import { PortfolioSelection } from "@/components/portfolio-selection";
import { ProfilePhotoUploader } from "../media-form";
import { savePortfolioDefaults } from "./actions";

type EditorProps = {
  photos: { id: string; src: string }[];
  initial: { bio: string; photoIds: string[] };
};

export function PortfolioEditor({ photos, initial }: EditorProps) {
  const [bio, setBio] = useState(initial.bio);
  const [selectedIds, setSelectedIds] = useState(initial.photoIds);
  const [error, action, saving] = useActionState(savePortfolioDefaults, "");
  return (
    <form className="account-edit-form portfolio-editor-form" action={action}>
      <label>Представление для заявки
        <textarea name="bio" value={bio} onChange={event => setBio(event.target.value)} rows={4}
          placeholder="Расскажите о своём опыте, специализации и проектах." maxLength={1200} readOnly={saving} />
      </label>
      <fieldset className="portfolio-editor-photos" disabled={saving}>
        <legend>Фотографии для заявок</legend>
        <p>Отметьте кадры, которые хотите прикладывать к новым заявкам.</p>
        {photos.length > 0 && <PortfolioSelection photos={photos} selectedIds={selectedIds} onChange={setSelectedIds} />}
        <ProfilePhotoUploader kind="photo" />
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="account-actions">
        <button className="account-button account-primary" type="submit" disabled={saving}>
          {saving ? "Сохраняем…" : "Сохранить портфолио"}
        </button>
      </div>
    </form>
  );
}
