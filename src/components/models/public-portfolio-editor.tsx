"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Button, TextField } from "@mui/material";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { api, ApiError, jsonRequest } from "@/lib/client-api";
import { MAX_PHOTO_BYTES, MAX_PHOTOS } from "@/lib/validation";
import type { PortfolioDraft, PortfolioFields } from "@/types/portfolio";
import { useSession } from "../session-provider";
import "../forms.css";
import "./public-portfolios.css";

const endpoint = "/api/portfolio";
const acceptedPhotoTypes = ["image/jpeg", "image/png", "image/webp"];
type LocalPhoto = { file: File; url: string };

export function PublicPortfolioEditor({ ownerId, initial, defaults }: {
  ownerId: string; initial: PortfolioDraft | null; defaults: PortfolioFields;
}) {
  const router = useRouter();
  const { user, loading } = useSession();
  const [draft, setDraft] = useState(initial);
  const [values, setValues] = useState<PortfolioFields>(initial ?? defaults);
  const [kept, setKept] = useState(initial?.photos ?? []);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [stale, setStale] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const total = kept.length + photos.length;

  useEffect(() => {
    const current = urls.current;
    return () => { current.forEach(url => URL.revokeObjectURL(url)); current.clear(); };
  }, []);

  function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!selected.length) return;
    if (total + selected.length > MAX_PHOTOS) {
      setError("В портфолио можно сохранить до трёх фото. Сначала уберите лишние.");
      return;
    }
    if (selected.some(file => !acceptedPhotoTypes.includes(file.type) || !file.size || file.size > MAX_PHOTO_BYTES)) {
      setError("Подойдут фотографии JPEG, PNG или WebP до 5 МБ каждая.");
      return;
    }
    const added = selected.map(file => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return { file, url };
    });
    setPhotos(old => [...old, ...added]);
    setError("");
    setFields(old => ({ ...old, photos: "" }));
  }

  function removePhoto(url: string) {
    URL.revokeObjectURL(url);
    urls.current.delete(url);
    setPhotos(old => old.filter(photo => photo.url !== url));
  }

  function showError(problem: unknown) {
    if (problem instanceof ApiError) {
      setFields(problem.fieldErrors);
      setStale(problem.status === 409);
    }
    setError(problem instanceof Error ? problem.message : "Не удалось сохранить портфолио.");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    const submitted = (event.nativeEvent as SubmitEvent).submitter;
    const publish = draft?.published === true || (submitted instanceof HTMLButtonElement && submitted.value === "publish");
    if (publish && total === 0) {
      setError("Добавьте хотя бы одну фотографию для публикации.");
      return;
    }
    const body = new FormData();
    Object.entries(values).forEach(([key, value]) => body.set(key, value));
    body.set("expectedUserId", ownerId);
    body.set("expectedVersion", String(draft?.version ?? 0));
    body.set("keepPhotoIds", JSON.stringify(kept));
    body.set("published", String(publish));
    photos.forEach(({ file }) => body.append("photos", file));
    setBusy(true);
    setError("");
    setNotice("");
    setFields({});
    try {
      const { portfolio } = await api<{ portfolio: PortfolioDraft }>(endpoint, { method: "PUT", body });
      setDraft(portfolio);
      setValues(portfolio);
      setKept(portfolio.photos);
      urls.current.forEach(url => URL.revokeObjectURL(url));
      urls.current.clear();
      setPhotos([]);
      setNotice(portfolio.published ? "Портфолио опубликовано." : "Черновик сохранён.");
    } catch (problem) {
      showError(problem);
    } finally {
      setBusy(false);
    }
  }

  async function hide() {
    if (!draft || busy || stale) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { portfolio } = await jsonRequest<{ portfolio: PortfolioDraft }>(endpoint, "PATCH", { expectedUserId: ownerId, expectedVersion: draft.version });
      setDraft(portfolio);
      setNotice("Портфолио скрыто. Его можно опубликовать снова по той же ссылке.");
    } catch (problem) {
      showError(problem);
    } finally {
      setBusy(false);
    }
  }

  function field(key: keyof PortfolioFields, label: string, maxLength: number, multiline = false) {
    return <TextField label={label} value={values[key]} required={key === "displayName"} multiline={multiline}
      minRows={multiline ? 4 : undefined} error={Boolean(fields[key])} helperText={fields[key]}
      slotProps={{ htmlInput: { maxLength, minLength: key === "displayName" ? 2 : undefined } }}
      onChange={event => setValues(old => ({ ...old, [key]: event.target.value }))} />;
  }

  if (!loading && (user?.id !== ownerId || user.role !== "model")) {
    return <Alert severity="warning" action={<Button onClick={() => router.refresh()}>Обновить</Button>}>
      Для редактирования откройте кабинет своего аккаунта модели.
    </Alert>;
  }

  return <div className="public-portfolio-editor">
    {error && <Alert severity="error" action={stale && <Button onClick={() => router.refresh()}>Загрузить актуальную версию</Button>}>{error}</Alert>}
    {notice && <Alert severity="success">{notice}</Alert>}
    {draft?.published && <div className="form-action-row">
      <Link href={`/portfolios/${draft.id}/`} className="text-link">Открыть опубликованное портфолио ↗</Link>
      <Button onClick={() => void hide()} disabled={busy || stale}>Скрыть с сайта</Button>
    </div>}
    <form className="application-form" onSubmit={save}>
      <fieldset className="application-fields" disabled={busy || stale || loading}>
        <legend className="visually-hidden">Данные портфолио</legend>
        {field("displayName", "Имя для публикации", 100)}
        <div className="form-fields">
          {field("city", "Город", 80)}
          {field("specialty", "Направление", 100)}
        </div>
        {field("description", "О себе и опыте", 1600, true)}
        <section className="application-editor-photos" aria-labelledby="portfolio-photos-heading">
          <h2 id="portfolio-photos-heading">Фотографии · {total} из {MAX_PHOTOS}</h2>
          <p className="form-note">Добавьте до трёх фотографий. Первая будет обложкой.</p>
          {total > 0 && <ul className="photo-preview-list">
            {kept.map((id, index) => <li className="photo-preview" key={id}>
              <Image src={`/api/portfolio/photos/${id}/`} alt={`Фото ${index + 1}`} width={110} height={140} unoptimized />
              <span>{index === 0 ? "Обложка" : `Фото ${index + 1}`}</span>
              <Button type="button" size="small" onClick={() => setKept(old => old.filter(photo => photo !== id))}>Убрать</Button>
            </li>)}
            {photos.map(({ url }, index) => <li className="photo-preview" key={url}>
              <Image src={url} alt={`Новое фото ${index + 1}`} width={110} height={140} unoptimized />
              <span>{kept.length === 0 && index === 0 ? "Обложка" : `Фото ${kept.length + index + 1}`}</span>
              <Button type="button" size="small" onClick={() => removePhoto(url)}>Убрать</Button>
            </li>)}
          </ul>}
          <input ref={fileInput} type="file" hidden multiple accept={acceptedPhotoTypes.join(",")} onChange={addPhotos} />
          <Button type="button" variant="outlined" disabled={total >= MAX_PHOTOS} onClick={() => fileInput.current?.click()}>Выбрать фото</Button>
          {(fields.photos || fields.photoIds) && <p className="form-error" role="alert">{fields.photos || fields.photoIds}</p>}
        </section>
        <p className="muted">После публикации эти поля и выбранные фото будут видны посетителям сайта. Загружайте только материалы, которыми готовы поделиться.</p>
        <div className="form-action-row">
          <Button type="submit" value="save" variant={draft?.published ? "contained" : "outlined"}>
            {draft?.published ? "Сохранить на сайте" : "Сохранить черновик"}
          </Button>
          {!draft?.published && <Button type="submit" value="publish" variant="contained">Опубликовать</Button>}
        </div>
      </fieldset>
    </form>
  </div>;
}
