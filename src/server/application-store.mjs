import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  InvalidApplicationPortfolioError,
  hasPortfolioTable,
  readApplicationPortfolio,
  readApplicationPortfolioPhoto,
  readAttachedPhotoDigests,
  storeApplicationPortfolio,
  updateApplicationPortfolio,
} from "./application-portfolio.mjs";
import { listMedia } from "./profile-media-store.mjs";

export { InvalidApplicationPortfolioError };

/** @import { ApplicationPortfolioInput, ApplicationPortfolioPhoto, ApplicationPortfolioUpdate } from "./application-portfolio.mjs" */
/** @typedef {"applications" | "model_inquiries"} RequestTable */

const columnDefinitions = {
  account_id: "TEXT",
  request_key: "TEXT",
  revision: "INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)",
};
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

function databasePath() {
  return resolve(process.env.RUNWAY_DATA_DIR || ".runway-data", "applications.sqlite");
}

function openWritableDatabase() {
  const path = databasePath();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  return new DatabaseSync(path, { timeout: 5000, enableForeignKeyConstraints: true });
}

/**
 * @param {DatabaseSync} database
 * @param {string} table
 * @param {string} column
 */
function hasColumn(database, table, column) {
  return Boolean(database.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = ?").get(table, column));
}

/** @param {DatabaseSync} database @param {RequestTable} table @param {keyof typeof columnDefinitions} column */
function addMissingColumn(database, table, column) {
  if (!hasColumn(database, table, column)) {
    database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${columnDefinitions[column]}`);
  }
}

/**
 * @param {DatabaseSync} database
 * @param {RequestTable} table
 * @param {(keyof typeof columnDefinitions)[]} columns
 */
function addMissingColumns(database, table, columns) {
  if (columns.every((column) => hasColumn(database, table, column))) return;
  inApplicationWriteTransaction(database, () => {
    for (const column of columns) addMissingColumn(database, table, column);
  });
}

/** @template T @param {DatabaseSync} database @param {() => T} work @returns {T} */
function inApplicationWriteTransaction(database, work) {
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    if (database.isTransaction) database.exec("ROLLBACK");
    throw error;
  }
}

/**
 * @param {{ targetId: string, targetTitle: string, kind: string, name: string, email: string }} application
 * @param {string | null} [accountId]
 * @param {ApplicationPortfolioInput | null} [portfolio]
 * @returns {string}
 */
export function saveApplication(application, accountId = null, portfolio = null) {
  const database = openWritableDatabase();

  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS applications (
        id TEXT PRIMARY KEY,
        target_id TEXT NOT NULL,
        target_title TEXT NOT NULL,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        email_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        account_id TEXT,
        revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
        UNIQUE (target_id, email_key)
      ) STRICT;
    `);
    addMissingColumns(database, "applications", ["account_id", "revision"]);

    // Account keys are disjoint from valid emails, preserving legacy guest deduplication.
    const deduplicationKey = accountId === null ? application.email.toLowerCase() : `account:${accountId}`;
    return inApplicationWriteTransaction(database, () => {
      const receipt = database.prepare(`
        SELECT id FROM applications WHERE target_id = ? AND email_key = ? AND account_id IS ?
      `).get(application.targetId, deduplicationKey, accountId);
      if (typeof receipt?.id === "string") return receipt.id;

      const id = randomUUID();
      database.prepare(`
        INSERT INTO applications (id, target_id, target_title, kind, name, email, email_key, created_at, account_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, application.targetId, application.targetTitle, application.kind,
        application.name, application.email, deduplicationKey, new Date().toISOString(), accountId,
      );
      if (portfolio !== null) storeApplicationPortfolio(database, id, accountId, portfolio);
      return id;
    });
  } finally {
    database.close();
  }
}

/** @template T @param {(database: DatabaseSync) => T} operation @returns {T | undefined} */
function readApplicationDatabase(operation) {
  const path = databasePath();
  if (!existsSync(path)) return undefined;
  const database = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    database.exec("BEGIN");
    const result = operation(database);
    database.exec("COMMIT");
    return result;
  } finally {
    database.close();
  }
}

/** @param {string} applicationId @param {ApplicationPortfolioPhoto[]} photos */
function linkApplicationPortfolioPhotos(applicationId, photos) {
  return photos.map((photo) => ({ ...photo, src: `/profile/portfolio/${applicationId}/${photo.id}` }));
}

/** @param {DatabaseSync} database */
function portfolioPresenceExpression(database) {
  return hasPortfolioTable(database)
    ? "EXISTS (SELECT 1 FROM application_portfolios WHERE application_id = applications.id)"
    : "0";
}

/**
 * @param {string} accountId The ID from the verified server session.
 * @param {string} targetId
 * @returns {{ id: string, hasPortfolio: boolean } | null}
 */
export function getExistingAccountApplication(accountId, targetId) {
  if (!accountId) return null;
  return readApplicationDatabase((database) => {
    if (!hasColumn(database, "applications", "account_id")) return null;
    const receipt = database.prepare(`
      SELECT id, ${portfolioPresenceExpression(database)} AS hasPortfolio FROM applications
      WHERE target_id = ? AND email_key = ? AND account_id = ?
    `).get(targetId, `account:${accountId}`, accountId);
    return typeof receipt?.id === "string" ? { id: receipt.id, hasPortfolio: Boolean(receipt.hasPortfolio) } : null;
  }) ?? null;
}

/** @typedef {"application" | "registration" | "inquiry" | "model-inquiry"} AccountRequestKind */
/** @typedef {{ id: string, kind: AccountRequestKind, title: string, targetId: string, name: string, email: string, message: string | null, revision: number, createdAt: string }} AccountRequestRow */
/** @typedef {AccountRequestRow & { portfolio: null | { bio: string, photos: (ApplicationPortfolioPhoto & { src: string })[] } }} AccountRequestForEdit */

/** @param {DatabaseSync} database @param {string} accountId @param {string} id @returns {AccountRequestRow | undefined} */
function readOwnedRequest(database, accountId, id) {
  if (hasColumn(database, "applications", "account_id")) {
    const revision = hasColumn(database, "applications", "revision") ? "revision" : "0";
    const application = database.prepare(`
      SELECT id, CASE WHEN kind IN ('registration', 'inquiry') THEN kind ELSE 'application' END AS kind,
             target_title AS title, target_id AS targetId, name, email, NULL AS message,
             ${revision} AS revision, created_at AS createdAt
      FROM applications WHERE id = ? AND account_id = ?
    `).get(id, accountId);
    if (application) return application;
  }
  if (!hasColumn(database, "model_inquiries", "account_id")) return undefined;

  const revision = hasColumn(database, "model_inquiries", "revision") ? "revision" : "0";
  return database.prepare(`
    SELECT id, 'model-inquiry' AS kind, model_name AS title, model_slug AS targetId, name, email, message,
           ${revision} AS revision, created_at AS createdAt
    FROM model_inquiries WHERE id = ? AND account_id = ?
  `).get(id, accountId);
}

/** @param {string} accountId The ID from the verified server session. @param {string} id @returns {AccountRequestForEdit | null} */
export function getAccountRequestForEdit(accountId, id) {
  if (!accountId) return null;
  return readApplicationDatabase((database) => {
    const request = readOwnedRequest(database, accountId, id);
    if (!request) return null;
    const snapshot = request.kind === "model-inquiry" ? null : readApplicationPortfolio(database, id, accountId);
    return { ...request, portfolio: snapshot ? { bio: snapshot.bio, photos: linkApplicationPortfolioPhotos(id, snapshot.photos) } : null };
  }) ?? null;
}

/** @param {string} accountId The ID from the verified server session. @param {string} id @returns {{ id: string, src: string }[]} */
export function listAdditionalRequestPhotos(accountId, id) {
  if (!accountId) return [];
  const attached = readApplicationDatabase((database) => {
    const request = readOwnedRequest(database, accountId, id);
    return request && request.kind !== "model-inquiry" ? readAttachedPhotoDigests(database, id) : null;
  });
  if (!attached) return [];

  return listMedia(accountId)
    .filter((photo) => photo.kind === "photo" && !attached.has(photo.digest))
    .map((photo) => ({ id: photo.id, src: `/profile/media/${photo.id}` }));
}

/**
 * @param {string} accountId The ID from the verified server session.
 * @param {string} id
 * @param {number} revision
 * @param {{ name: string, email: string, message?: string, portfolio?: ApplicationPortfolioUpdate | null }} changes
 * @returns {"saved" | "conflict" | "missing"}
 */
export function updateAccountRequest(accountId, id, revision, changes) {
  if (!accountId || !existsSync(databasePath())) return "missing";
  const database = openWritableDatabase();
  try {
    return inApplicationWriteTransaction(database, () => {
      const request = readOwnedRequest(database, accountId, id);
      if (!request) return "missing";
      if (request.revision !== revision) return "conflict";

      const name = typeof changes.name === "string" ? changes.name.trim() : "";
      const email = typeof changes.email === "string" ? changes.email.trim() : "";
      if (!name || name.length > 100 || email.length > 254 || !emailPattern.test(email)) {
        throw new RangeError("Invalid request contact details");
      }

      if (request.kind === "model-inquiry") {
        if (changes.portfolio != null) throw new InvalidApplicationPortfolioError("details");
        const message = typeof changes.message === "string" ? changes.message.trim() : request.message;
        if (changes.message !== undefined && (typeof changes.message !== "string" || !message || message.length > 2000)) {
          throw new RangeError("Invalid model inquiry message");
        }

        addMissingColumn(database, "model_inquiries", "revision");
        const result = database.prepare(`
          UPDATE model_inquiries SET name = ?, email = ?, message = ?, revision = revision + 1
          WHERE id = ? AND account_id = ? AND revision = ?
        `).run(name, email, message, id, accountId, revision);
        return result.changes ? "saved" : "conflict";
      }

      addMissingColumn(database, "applications", "revision");
      const result = database.prepare(`
        UPDATE applications SET name = ?, email = ?, revision = revision + 1
        WHERE id = ? AND account_id = ? AND revision = ?
      `).run(name, email, id, accountId, revision);
      if (!result.changes) return "conflict";
      updateApplicationPortfolio(database, id, accountId, name, changes.portfolio);
      return "saved";
    });
  } finally {
    database.close();
  }
}

/** @param {string} accountId @param {string} applicationId */
export function getAccountApplicationPortfolio(accountId, applicationId) {
  if (!accountId) return null;
  const portfolio = readApplicationDatabase((database) => readApplicationPortfolio(database, applicationId, accountId));
  if (!portfolio) return null;
  return {
    ...portfolio,
    photos: linkApplicationPortfolioPhotos(applicationId, portfolio.photos),
  };
}

/** @param {string} accountId @param {string} applicationId @param {string} photoId */
export function getAccountApplicationPortfolioPhoto(accountId, applicationId, photoId) {
  if (!accountId) return undefined;
  return readApplicationDatabase((database) => readApplicationPortfolioPhoto(database, applicationId, photoId, accountId));
}

/**
 * Trusted local CLI only. Access is controlled by filesystem permissions.
 * @param {string} applicationId
 * @param {boolean} includeFiles
 */
export function getLocalApplicationPortfolio(applicationId, includeFiles) {
  return readApplicationDatabase((database) => {
    const portfolio = readApplicationPortfolio(database, applicationId, null);
    if (!portfolio) return null;
    const files = includeFiles ? portfolio.photos.map(({ id }) => {
      const data = readApplicationPortfolioPhoto(database, applicationId, id, null);
      if (!data) throw new Error("Application portfolio photo unavailable");
      return data;
    }) : [];
    return { portfolio, files };
  }) ?? null;
}

export function listApplications() {
  const path = databasePath();
  if (!existsSync(path)) return [];

  const database = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    if (!database.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'applications'").get()) return [];
    return database.prepare(`
      SELECT id, target_id AS targetId, target_title AS targetTitle, kind, name, email,
             created_at AS createdAt
      FROM applications ORDER BY created_at DESC, id DESC
    `).all();
  } finally {
    database.close();
  }
}

/**
 * @param {{ modelSlug: string, modelName: string, name: string, email: string, message: string, requestId: string }} inquiry
 * @param {string | null} [accountId]
 * @returns {string}
 */
export function saveModelInquiry(inquiry, accountId = null) {
  const database = openWritableDatabase();
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS model_inquiries (
        id TEXT PRIMARY KEY,
        model_slug TEXT NOT NULL,
        model_name TEXT NOT NULL,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL,
        account_id TEXT,
        request_key TEXT,
        revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0)
      ) STRICT;
    `);
    addMissingColumns(database, "model_inquiries", ["account_id", "request_key", "revision"]);
    database.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS model_inquiries_account_request
      ON model_inquiries (account_id, request_key) WHERE account_id IS NOT NULL;
    `);

    const newId = accountId === null ? inquiry.requestId : randomUUID();
    const requestKey = accountId === null ? null : inquiry.requestId;
    database.prepare(`
      INSERT INTO model_inquiries (id, model_slug, model_name, name, email, message, created_at, account_id, request_key)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT DO NOTHING
    `).run(
      newId, inquiry.modelSlug, inquiry.modelName, inquiry.name,
      inquiry.email, inquiry.message, new Date().toISOString(), accountId, requestKey,
    );
    const receipt = accountId === null ? database.prepare(`
      SELECT id FROM model_inquiries WHERE id = ? AND model_slug = ? AND account_id IS NULL
    `).get(newId, inquiry.modelSlug) : database.prepare(`
      SELECT id FROM model_inquiries WHERE account_id = ? AND request_key = ? AND model_slug = ?
    `).get(accountId, requestKey, inquiry.modelSlug);
    if (typeof receipt?.id !== "string") {
      throw new Error("Model inquiry receipt unavailable");
    }
    return receipt.id;
  } finally {
    database.close();
  }
}

export function listModelInquiries() {
  const path = databasePath();
  if (!existsSync(path)) return [];

  const database = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    if (!database.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'model_inquiries'").get()) return [];
    return database.prepare(`
      SELECT id, model_slug AS modelSlug, model_name AS modelName, name, email, message,
             created_at AS createdAt
      FROM model_inquiries ORDER BY created_at DESC, id DESC
    `).all();
  } finally {
    database.close();
  }
}

/**
 * @typedef {{ id: string, title: string, createdAt: string, kind: "registration" | "application" | "inquiry" | "model-inquiry", hasPortfolio: boolean }} AccountActivity
 */

/**
 * @param {string} accountId The ID from the verified server session.
 * @returns {AccountActivity[]}
 */
export function listAccountActivity(accountId) {
  const path = databasePath();
  if (!accountId || !existsSync(path)) return [];

  const database = new DatabaseSync(path, { readOnly: true, timeout: 5000 });
  try {
    const applications = hasColumn(database, "applications", "account_id") ? database.prepare(`
      SELECT id, target_title AS title, created_at AS createdAt, kind, ${portfolioPresenceExpression(database)} AS hasPortfolio
      FROM applications WHERE account_id = ?
    `).all(accountId).map(({ hasPortfolio, ...application }) => ({ ...application, hasPortfolio: Boolean(hasPortfolio) })) : [];
    const inquiries = hasColumn(database, "model_inquiries", "account_id") ? database.prepare(`
      SELECT id, model_name AS title, created_at AS createdAt, 'model-inquiry' AS kind
      FROM model_inquiries WHERE account_id = ?
    `).all(accountId).map((inquiry) => ({ ...inquiry, hasPortfolio: false })) : [];

    const activity = /** @type {AccountActivity[]} */ ([...applications, ...inquiries]);
    return activity.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id));
  } finally {
    database.close();
  }
}
