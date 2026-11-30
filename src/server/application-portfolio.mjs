import { randomUUID } from "node:crypto";
import { PROFILE_PORTFOLIO_LIMIT, readPortfolioSelection } from "./profile-media-store.mjs";

/** @import { DatabaseSync } from "node:sqlite" */
/** @typedef {{ name: string, bio: string, photoIds: string[] }} ApplicationPortfolioInput */
/** @typedef {{ bio: string, retainedPhotoIds: string[], photoIds: string[] }} ApplicationPortfolioUpdate */
/** @typedef {{ id: string, width: number, height: number }} ApplicationPortfolioPhoto */
/** @typedef {ApplicationPortfolioPhoto & { digest: string, data?: Uint8Array }} PortfolioPhotoRecord */
/** @typedef {{ name: string, bio: string, targetTitle: string, createdAt: string, photos: ApplicationPortfolioPhoto[] }} ApplicationPortfolio */

export class InvalidApplicationPortfolioError extends Error {
  /** @param {"details" | "photos"} reason */
  constructor(reason) {
    super(`Invalid application portfolio ${reason}`);
    this.name = "InvalidApplicationPortfolioError";
    this.reason = reason;
  }
}

/** @param {DatabaseSync} database */
export function hasPortfolioTable(database) {
  return Boolean(database.prepare(`
    SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'application_portfolios'
  `).get());
}

/** @param {DatabaseSync} database @param {string} applicationId @returns {Set<string>} */
export function readAttachedPhotoDigests(database, applicationId) {
  if (!hasPortfolioTable(database)) return new Set();
  return new Set(database.prepare(`
    SELECT digest FROM application_portfolio_photos WHERE application_id = ?
  `).all(applicationId).map(({ digest }) => digest));
}

/**
 * @param {DatabaseSync} database The active application write transaction.
 * @param {string} applicationId
 * @param {string | null} accountId
 * @param {ApplicationPortfolioInput} portfolio
 */
export function storeApplicationPortfolio(database, applicationId, accountId, portfolio) {
  if (!accountId || typeof portfolio.name !== "string" || typeof portfolio.bio !== "string") {
    throw new InvalidApplicationPortfolioError("details");
  }
  const name = portfolio.name.trim();
  const bio = portfolio.bio.trim();
  if (!name || name.length > 100 || bio.length > 1200) {
    throw new InvalidApplicationPortfolioError("details");
  }

  const photoIds = uniquePhotoIds(portfolio.photoIds);
  if ((!bio && !photoIds.length) || photoIds.length !== portfolio.photoIds.length) {
    throw new InvalidApplicationPortfolioError("photos");
  }
  const photos = resolveNewProfilePhotos(accountId, photoIds).map((photo) => ({ ...photo, id: randomUUID() }));
  writeApplicationPortfolio(database, applicationId, name, bio, photos);
}

/** @param {string[]} values */
function uniquePhotoIds(values) {
  if (!Array.isArray(values) || values.some((id) => typeof id !== "string" || id.length !== 36)) {
    throw new InvalidApplicationPortfolioError("photos");
  }
  const ids = [...new Set(values)];
  if (ids.length > PROFILE_PORTFOLIO_LIMIT) throw new InvalidApplicationPortfolioError("photos");
  return ids;
}

/** @param {string} accountId @param {string[]} ids */
function resolveNewProfilePhotos(accountId, ids) {
  const matches = new Map(readPortfolioSelection(accountId, ids).map((photo) => [photo.id, photo]));
  return ids.map((id) => {
    const photo = matches.get(id);
    if (!photo) throw new InvalidApplicationPortfolioError("photos");
    return photo;
  });
}

/**
 * @param {DatabaseSync} database
 * @param {string} applicationId
 * @param {string} name
 * @param {string} bio
 * @param {PortfolioPhotoRecord[]} photos
 */
function writeApplicationPortfolio(database, applicationId, name, bio, photos) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS application_portfolios (
      application_id TEXT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      bio TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS application_portfolio_blobs (
      digest TEXT PRIMARY KEY,
      data BLOB NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS application_portfolio_photos (
      id TEXT PRIMARY KEY,
      application_id TEXT NOT NULL REFERENCES application_portfolios(application_id) ON DELETE CASCADE,
      position INTEGER NOT NULL CHECK (position >= 0),
      digest TEXT NOT NULL REFERENCES application_portfolio_blobs(digest),
      width INTEGER NOT NULL CHECK (width > 0),
      height INTEGER NOT NULL CHECK (height > 0),
      UNIQUE (application_id, position)
    ) STRICT;
  `);
  database.prepare(`
    INSERT INTO application_portfolios (application_id, name, bio) VALUES (?, ?, ?)
    ON CONFLICT(application_id) DO UPDATE SET name = excluded.name, bio = excluded.bio
  `).run(applicationId, name, bio);
  database.prepare("DELETE FROM application_portfolio_photos WHERE application_id = ?").run(applicationId);

  const writeBlob = database.prepare(`
    INSERT INTO application_portfolio_blobs (digest, data) VALUES (?, ?) ON CONFLICT (digest) DO NOTHING
  `);
  const writePhoto = database.prepare(`
    INSERT INTO application_portfolio_photos (id, application_id, position, digest, width, height)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const [position, { id, digest, data, width, height }] of photos.entries()) {
    if (data) writeBlob.run(digest, data);
    writePhoto.run(id, applicationId, position, digest, width, height);
  }
}

/**
 * @param {DatabaseSync} database The active, owner-checked application write transaction.
 * @param {string} applicationId
 * @param {string} accountId
 * @param {string} name
 * @param {ApplicationPortfolioUpdate | null} [portfolio]
 */
export function updateApplicationPortfolio(database, applicationId, accountId, name, portfolio) {
  const hasTable = hasPortfolioTable(database);
  if (portfolio === undefined) {
    if (hasTable) database.prepare("UPDATE application_portfolios SET name = ? WHERE application_id = ?").run(name, applicationId);
    return;
  }

  const existing = /** @type {PortfolioPhotoRecord[]} */ (hasTable ? database.prepare(`
    SELECT id, digest, width, height FROM application_portfolio_photos WHERE application_id = ?
  `).all(applicationId) : []);
  const selected = portfolio === null ? null : resolvePortfolioEdit(accountId, portfolio, existing);
  if (selected && (selected.bio || selected.photos.length)) {
    writeApplicationPortfolio(database, applicationId, name, selected.bio, selected.photos);
  } else if (hasTable) {
    database.prepare("DELETE FROM application_portfolios WHERE application_id = ?").run(applicationId);
  }

  const kept = new Set(selected?.photos.map(({ digest }) => digest));
  if (existing.every(({ digest }) => kept.has(digest))) return;
  database.exec("CREATE INDEX IF NOT EXISTS application_portfolio_blob_use ON application_portfolio_photos(digest)");
  const removeUnusedBlob = database.prepare(`
    DELETE FROM application_portfolio_blobs WHERE digest = ? AND NOT EXISTS (
      SELECT 1 FROM application_portfolio_photos WHERE digest = ?
    )
  `);
  for (const { digest } of existing) {
    if (!kept.has(digest)) removeUnusedBlob.run(digest, digest);
  }
}

/**
 * @param {string} accountId
 * @param {ApplicationPortfolioUpdate} portfolio
 * @param {PortfolioPhotoRecord[]} existing
 */
function resolvePortfolioEdit(accountId, portfolio, existing) {
  if (typeof portfolio.bio !== "string" || portfolio.bio.trim().length > 1200) {
    throw new InvalidApplicationPortfolioError("details");
  }
  const existingById = new Map(existing.map((photo) => [photo.id, photo]));
  const existingByDigest = new Map(existing.map((photo) => [photo.digest, photo]));
  const selected = new Map();
  for (const id of uniquePhotoIds(portfolio.retainedPhotoIds)) {
    const photo = existingById.get(id);
    if (!photo) throw new InvalidApplicationPortfolioError("photos");
    selected.set(photo.digest, photo);
  }
  for (const photo of resolveNewProfilePhotos(accountId, uniquePhotoIds(portfolio.photoIds))) {
    if (selected.has(photo.digest)) continue;
    selected.set(photo.digest, existingByDigest.get(photo.digest) ?? { ...photo, id: randomUUID() });
  }
  if (selected.size > PROFILE_PORTFOLIO_LIMIT) throw new InvalidApplicationPortfolioError("photos");
  return { bio: portfolio.bio.trim(), photos: [...selected.values()] };
}

/**
 * @param {DatabaseSync} database
 * @param {string} applicationId
 * @param {string | null} accountId Null only for the trusted local CLI.
 * @returns {ApplicationPortfolio | null}
 */
export function readApplicationPortfolio(database, applicationId, accountId) {
  if (!hasPortfolioTable(database)) return null;
  const snapshot = database.prepare(`
    SELECT p.name, p.bio, a.target_title AS targetTitle, a.created_at AS createdAt
    FROM application_portfolios p JOIN applications a ON a.id = p.application_id
    WHERE p.application_id = ? AND (? IS NULL OR a.account_id = ?)
  `).get(applicationId, accountId, accountId);
  if (!snapshot) return null;

  const photos = database.prepare(`
    SELECT id, width, height FROM application_portfolio_photos
    WHERE application_id = ? ORDER BY position
  `).all(applicationId);
  return { name: snapshot.name, bio: snapshot.bio, targetTitle: snapshot.targetTitle, createdAt: snapshot.createdAt, photos };
}

/**
 * @param {DatabaseSync} database
 * @param {string} applicationId
 * @param {string} photoId
 * @param {string | null} accountId Null only for the trusted local CLI.
 * @returns {Uint8Array | undefined}
 */
export function readApplicationPortfolioPhoto(database, applicationId, photoId, accountId) {
  if (!hasPortfolioTable(database)) return undefined;
  return database.prepare(`
    SELECT b.data
    FROM application_portfolio_photos p
    JOIN application_portfolio_blobs b ON b.digest = p.digest
    JOIN applications a ON a.id = p.application_id
    WHERE p.application_id = ? AND p.id = ? AND (? IS NULL OR a.account_id = ?)
  `).get(applicationId, photoId, accountId, accountId)?.data;
}
