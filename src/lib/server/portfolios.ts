import { randomUUID } from "node:crypto";
import type { PortfolioDraft, PortfolioFields, PublicPortfolio } from "@/types/portfolio";
import { database } from "./db";
import { ApiFailure } from "./http";
import type { PreparedPhoto } from "./uploads";

type PortfolioRow = PortfolioFields & { id: string; published: 0 | 1; version: number };

const portfolioFields = `model_portfolios.id, display_name AS displayName, model_portfolios.city, specialty, description`;

export function isPortfolioId(value: string) {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
}

function photoIds(portfolioId: string) {
  return (database().prepare("SELECT id FROM model_portfolio_photos WHERE portfolio_id=? ORDER BY position").all(portfolioId) as { id: string }[])
    .map(({ id }) => id);
}

export function readPortfolioDraft(userId: string): PortfolioDraft | null {
  const row = database().prepare(`SELECT ${portfolioFields}, published, version FROM model_portfolios WHERE user_id=?`)
    .get(userId) as PortfolioRow | undefined;
  return row ? { ...row, published: row.published === 1, photos: photoIds(row.id) } : null;
}

export function listPublicPortfolios(): PublicPortfolio[] {
  const rows = database().prepare(`
    SELECT ${portfolioFields}, (
      SELECT id FROM model_portfolio_photos WHERE portfolio_id=model_portfolios.id ORDER BY position LIMIT 1
    ) AS cover
    FROM model_portfolios JOIN users ON users.id=model_portfolios.user_id
    WHERE model_portfolios.published=1 AND users.role='model' AND users.is_blocked=0
    ORDER BY updated_at DESC, model_portfolios.id
  `).all() as (Omit<PublicPortfolio, "photos"> & { cover: string | null })[];
  return rows.map(({ cover, ...row }) => ({ ...row, photos: cover ? [cover] : [] }));
}

export function findPublicPortfolio(id: string): PublicPortfolio | null {
  if (!isPortfolioId(id)) return null;
  const row = database().prepare(`
    SELECT ${portfolioFields} FROM model_portfolios JOIN users ON users.id=model_portfolios.user_id
    WHERE model_portfolios.id=? AND model_portfolios.published=1 AND users.role='model' AND users.is_blocked=0
  `).get(id) as Omit<PublicPortfolio, "photos"> | undefined;
  return row ? { ...row, photos: photoIds(row.id) } : null;
}

export function readPortfolioPhoto(id: string, viewerId: string | null) {
  if (!isPortfolioId(id)) return null;
  const row = database().prepare(`
    SELECT jpeg FROM model_portfolio_photos AS photo
    JOIN model_portfolios AS portfolio ON portfolio.id=photo.portfolio_id
    JOIN users ON users.id=portfolio.user_id
    WHERE photo.id=? AND users.role='model' AND users.is_blocked=0 AND (portfolio.published=1 OR portfolio.user_id=?)
  `).get(id, viewerId) as { jpeg: Uint8Array } | undefined;
  return row?.jpeg ?? null;
}

function requireCurrentDraft(userId: string, expectedVersion: number) {
  const draft = readPortfolioDraft(userId);
  if ((draft?.version ?? 0) !== expectedVersion) {
    throw new ApiFailure(409, "Портфолио уже изменилось. Откройте актуальную версию перед сохранением.");
  }
  return draft;
}

export function savePortfolioDraft(userId: string, expectedVersion: number, fields: PortfolioFields, keepPhotoIds: string[], photos: PreparedPhoto[], published: boolean) {
  const existing = requireCurrentDraft(userId, expectedVersion);
  if (keepPhotoIds.some(id => !existing?.photos.includes(id))) {
    throw new ApiFailure(422, "Некоторые фотографии недоступны.", { photos: "Выберите фотографии из своего портфолио." });
  }

  const db = database();
  const id = existing?.id ?? randomUUID();
  db.prepare(`
    INSERT INTO model_portfolios(id,user_id,display_name,city,specialty,description,published,version,updated_at)
    VALUES(?,?,?,?,?,?,?,1,?)
    ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,city=excluded.city,specialty=excluded.specialty,
      description=excluded.description,published=excluded.published,version=model_portfolios.version+1,updated_at=excluded.updated_at
  `).run(id, userId, fields.displayName, fields.city, fields.specialty, fields.description, Number(published), new Date().toISOString());

  const remove = db.prepare("DELETE FROM model_portfolio_photos WHERE portfolio_id=? AND id=?");
  for (const photoId of existing?.photos ?? []) {
    if (!keepPhotoIds.includes(photoId)) remove.run(id, photoId);
  }
  const move = db.prepare("UPDATE model_portfolio_photos SET position=? WHERE portfolio_id=? AND id=?");
  keepPhotoIds.forEach((photoId, position) => move.run(position, id, photoId));
  const insert = db.prepare("INSERT INTO model_portfolio_photos(id,portfolio_id,position,jpeg) VALUES(?,?,?,?)");
  photos.forEach((photo, position) => insert.run(randomUUID(), id, keepPhotoIds.length + position, photo.data));
  return readPortfolioDraft(userId);
}

export function unpublishPortfolio(userId: string, expectedVersion: number) {
  const draft = requireCurrentDraft(userId, expectedVersion);
  if (!draft?.published) return draft;
  database().prepare("UPDATE model_portfolios SET published=0,version=version+1,updated_at=? WHERE user_id=?")
    .run(new Date().toISOString(), userId);
  return readPortfolioDraft(userId);
}
