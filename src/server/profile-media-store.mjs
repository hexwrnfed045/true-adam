import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** @typedef {{ id: string, kind: "avatar" | "photo", width: number, height: number }} PhotoInfo */

export const PROFILE_PORTFOLIO_LIMIT = 12;

function databasePath() {
  return resolve(process.env.RUNWAY_DATA_DIR || ".runway-data", "profile-media.sqlite");
}

function openWritableDatabase() {
  const path = databasePath();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(path, { timeout: 5000 });
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS profile_media (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('avatar', 'photo')),
        data BLOB NOT NULL,
        digest TEXT NOT NULL,
        width INTEGER NOT NULL CHECK (width > 0),
        height INTEGER NOT NULL CHECK (height > 0),
        created_at TEXT NOT NULL
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS profile_media_one_avatar
        ON profile_media (account_id) WHERE kind = 'avatar';
      CREATE UNIQUE INDEX IF NOT EXISTS profile_media_unique_photo
        ON profile_media (account_id, digest) WHERE kind = 'photo';
      CREATE INDEX IF NOT EXISTS profile_media_account ON profile_media (account_id, created_at);
    `);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

/**
 * @param {string} accountId
 * @returns {(PhotoInfo & { digest: string })[]}
 */
export function listMedia(accountId) {
  const path = databasePath();
  if (!existsSync(path)) return [];

  const database = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    if (!database.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'profile_media' AND type = 'table'").get()) return [];
    return database.prepare(`
      SELECT id, kind, width, height, digest FROM profile_media
      WHERE account_id = ? ORDER BY created_at DESC, id DESC
    `).all(accountId);
  } finally {
    database.close();
  }
}

/**
 * @param {string} accountId
 * @param {string} id
 * @returns {{ data: Uint8Array } | undefined}
 */
export function readMedia(accountId, id) {
  const path = databasePath();
  if (!existsSync(path)) return undefined;

  const database = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    if (!database.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'profile_media' AND type = 'table'").get()) return undefined;
    return database.prepare("SELECT data FROM profile_media WHERE account_id = ? AND id = ?").get(accountId, id);
  } finally {
    database.close();
  }
}

/**
 * @param {string} accountId
 * @param {string[]} photoIds
 * @returns {{ id: string, data: Uint8Array, digest: string, width: number, height: number }[]}
 */
export function readPortfolioSelection(accountId, photoIds) {
  const path = databasePath();
  if (!photoIds.length || !existsSync(path)) return [];
  const database = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    if (!database.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'profile_media' AND type = 'table'").get()) return [];
    const parameters = photoIds.map(() => "?").join(", ");
    return database.prepare(`
      SELECT id, data, digest, width, height FROM profile_media
      WHERE account_id = ? AND kind = 'photo' AND id IN (${parameters})
    `).all(accountId, ...photoIds);
  } finally {
    database.close();
  }
}

/**
 * @param {PhotoInfo & { accountId: string, data: Uint8Array, digest: string, createdAt: string }} photo
 * @param {number} portfolioLimit
 * @returns {"saved" | "limit"}
 */
export function writeMedia(photo, portfolioLimit) {
  const database = openWritableDatabase();
  try {
    const { id, accountId, data, digest, width, height, createdAt } = photo;
    if (photo.kind === "avatar") {
      database.prepare(`
        INSERT INTO profile_media (id, account_id, kind, data, digest, width, height, created_at)
        VALUES (?, ?, 'avatar', ?, ?, ?, ?, ?)
        ON CONFLICT (account_id) WHERE kind = 'avatar' DO UPDATE SET
          id = excluded.id, data = excluded.data, digest = excluded.digest,
          width = excluded.width, height = excluded.height, created_at = excluded.created_at
        WHERE profile_media.digest <> excluded.digest
      `).run(id, accountId, data, digest, width, height, createdAt);
      return "saved";
    }

    const inserted = database.prepare(`
      INSERT INTO profile_media (id, account_id, kind, data, digest, width, height, created_at)
      SELECT ?, ?, 'photo', ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM profile_media WHERE account_id = ? AND kind = 'photo') < ?
      ON CONFLICT (account_id, digest) WHERE kind = 'photo' DO NOTHING
    `).run(id, accountId, data, digest, width, height, createdAt, accountId, portfolioLimit);
    if (inserted.changes > 0) return "saved";

    const existing = database.prepare(
      "SELECT 1 FROM profile_media WHERE account_id = ? AND kind = 'photo' AND digest = ?",
    ).get(accountId, digest);
    return existing ? "saved" : "limit";
  } finally {
    database.close();
  }
}

/** @param {string} accountId @param {string} id */
export function removeMedia(accountId, id) {
  if (!existsSync(databasePath())) return;
  const database = openWritableDatabase();
  try {
    database.prepare("DELETE FROM profile_media WHERE account_id = ? AND id = ?").run(accountId, id);
  } finally {
    database.close();
  }
}
