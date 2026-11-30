import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isProgramEventId } from "../data/program-event-ids.mjs";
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
  status: "TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'withdrawn'))",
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

/** @param {DatabaseSync} database @param {RequestTable} table */
function requestStatusColumn(database, table) {
  const submission = hasColumn(database, table, "status") ? `${table}.status` : "'submitted'";
  if (table !== "applications" || !hasColumn(database, "application_decisions", "decision")) return submission;
  return `CASE WHEN ${submission} = 'withdrawn' THEN 'withdrawn'
    ELSE COALESCE((SELECT decision FROM application_decisions WHERE application_id = applications.id), 'submitted') END`;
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
        status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'withdrawn')),
        UNIQUE (target_id, email_key)
      ) STRICT;
    `);
    addMissingColumns(database, "applications", ["account_id", "revision"]);

    const deduplicationKey = accountId === null ? application.email.toLowerCase() : `account:${accountId}:${application.kind}`;
    return inApplicationWriteTransaction(database, () => {
      const receipt = accountId === null ? database.prepare(`
        SELECT id FROM applications WHERE target_id = ? AND email_key = ? AND account_id IS NULL
      `).get(application.targetId, deduplicationKey) : database.prepare(`
        SELECT id FROM applications WHERE target_id = ? AND kind = ? AND account_id = ?
          AND email_key IN (?, ?)
      `).get(application.targetId, application.kind, accountId, deduplicationKey, `account:${accountId}`);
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
 * @param {string} kind
 * @returns {{ id: string, hasPortfolio: boolean, status: AccountRequestStatus } | null}
 */
export function getExistingAccountApplication(accountId, targetId, kind) {
  if (!accountId) return null;
  return readApplicationDatabase((database) => {
    if (!hasColumn(database, "applications", "account_id")) return null;
    const receipt = database.prepare(`
      SELECT id, ${portfolioPresenceExpression(database)} AS hasPortfolio,
             ${requestStatusColumn(database, "applications")} AS status FROM applications
      WHERE target_id = ? AND kind = ? AND account_id = ? AND email_key IN (?, ?)
    `).get(targetId, kind, accountId, `account:${accountId}:${kind}`, `account:${accountId}`);
    return typeof receipt?.id === "string" ? {
      id: receipt.id,
      hasPortfolio: Boolean(receipt.hasPortfolio),
      status: /** @type {AccountRequestStatus} */ (receipt.status),
    } : null;
  }) ?? null;
}

/** @typedef {"application" | "registration" | "inquiry" | "model-inquiry"} AccountRequestKind */
/** @typedef {"accepted" | "rejected"} ApplicationDecision */
/** @typedef {"submitted" | "withdrawn" | ApplicationDecision} AccountRequestStatus */
/** @typedef {{ id: string, kind: AccountRequestKind, title: string, targetId: string, name: string, email: string, message: string | null, revision: number, createdAt: string, status: AccountRequestStatus }} AccountRequestRow */
/** @typedef {AccountRequestRow & { portfolio: null | { bio: string, photos: (ApplicationPortfolioPhoto & { src: string })[] } }} AccountRequestForEdit */

/** @param {DatabaseSync} database @param {string} accountId @param {string} id @returns {AccountRequestRow | undefined} */
function readOwnedRequest(database, accountId, id) {
  if (hasColumn(database, "applications", "account_id")) {
    const revision = hasColumn(database, "applications", "revision") ? "revision" : "0";
    const application = database.prepare(`
      SELECT id, CASE WHEN kind IN ('registration', 'inquiry') THEN kind ELSE 'application' END AS kind,
             target_title AS title, target_id AS targetId, name, email, NULL AS message,
             ${revision} AS revision, created_at AS createdAt, ${requestStatusColumn(database, "applications")} AS status
      FROM applications WHERE id = ? AND account_id = ?
    `).get(id, accountId);
    if (application) return application;
  }
  if (!hasColumn(database, "model_inquiries", "account_id")) return undefined;

  const revision = hasColumn(database, "model_inquiries", "revision") ? "revision" : "0";
  return database.prepare(`
    SELECT id, 'model-inquiry' AS kind, model_name AS title, model_slug AS targetId, name, email, message,
           ${revision} AS revision, created_at AS createdAt, ${requestStatusColumn(database, "model_inquiries")} AS status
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
    if (!request || request.status !== "submitted" || request.kind === "model-inquiry") return null;
    if (request.kind !== "application" && !readApplicationPortfolio(database, id, accountId)) return null;
    return readAttachedPhotoDigests(database, id);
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
      if (request.status !== "submitted" || request.revision !== revision) return "conflict";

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

      if (changes.portfolio != null && request.kind !== "application" && !readApplicationPortfolio(database, id, accountId)) {
        throw new InvalidApplicationPortfolioError("details");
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

/**
 * @param {string} accountId The ID from the verified server session.
 * @param {string} id
 * @param {number} revision
 * @returns {"saved" | "conflict" | "missing"}
 */
export function withdrawAccountRequest(accountId, id, revision) {
  if (!accountId || !existsSync(databasePath())) return "missing";
  const database = openWritableDatabase();
  try {
    return inApplicationWriteTransaction(database, () => {
      const request = readOwnedRequest(database, accountId, id);
      if (!request) return "missing";
      if (request.status === "withdrawn") return "saved";
      if (request.status === "rejected" || request.revision !== revision) return "conflict";

      const table = request.kind === "model-inquiry" ? "model_inquiries" : "applications";
      addMissingColumn(database, table, "revision");
      addMissingColumn(database, table, "status");
      const result = database.prepare(`
        UPDATE ${table} SET status = 'withdrawn', revision = revision + 1
        WHERE id = ? AND account_id = ? AND revision = ? AND status = 'submitted'
      `).run(id, accountId, revision);
      return result.changes ? "saved" : "conflict";
    });
  } finally {
    database.close();
  }
}

/**
 * Trusted local administration CLI only. A program event has a single organizer.
 * @param {string} organizerId An active organizer account verified by the caller.
 * @param {string} eventId
 */
export function assignOrganizerEvent(organizerId, eventId) {
  if (!organizerId || !isProgramEventId(eventId)) return false;
  const database = openWritableDatabase();
  try {
    return inApplicationWriteTransaction(database, () => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS organizer_events (
          event_id TEXT PRIMARY KEY,
          organizer_id TEXT NOT NULL
        ) STRICT;
      `);
      database.prepare(`
        INSERT INTO organizer_events (event_id, organizer_id) VALUES (?, ?)
        ON CONFLICT(event_id) DO NOTHING
      `).run(eventId, organizerId);
      return database.prepare("SELECT organizer_id FROM organizer_events WHERE event_id = ?")
        .get(eventId)?.organizer_id === organizerId;
    });
  } finally {
    database.close();
  }
}

/** @param {string} organizerId */
export function listOrganizerEvents(organizerId) {
  if (!organizerId) return [];
  return readApplicationDatabase((database) => {
    if (!hasColumn(database, "organizer_events", "organizer_id")) return [];
    return /** @type {string[]} */ (database.prepare(`
      SELECT event_id FROM organizer_events WHERE organizer_id = ? ORDER BY event_id
    `).all(organizerId).map(({ event_id }) => event_id));
  }) ?? [];
}

/** @typedef {{ id: string, targetId: string, title: string, kind: "application" | "registration", name: string, email: string, createdAt: string, revision: number, status: AccountRequestStatus }} OrganizerApplication */

/** @param {DatabaseSync} database @param {boolean} [includeAccount] */
function organizerApplicationsQuery(database, includeAccount = false) {
  if (!hasColumn(database, "organizer_events", "organizer_id") || !hasColumn(database, "applications", "account_id")) {
    return null;
  }
  const revision = hasColumn(database, "applications", "revision") ? "applications.revision" : "0";
  return `
    SELECT applications.id, target_id AS targetId, target_title AS title, kind, name, email, created_at AS createdAt,
           ${revision} AS revision, ${requestStatusColumn(database, "applications")} AS status
           ${includeAccount ? ", account_id AS accountId" : ""}
    FROM applications JOIN organizer_events ON organizer_events.event_id = applications.target_id
    WHERE organizer_events.organizer_id = ? AND applications.account_id IS NOT NULL
      AND applications.kind IN ('application', 'registration')
  `;
}

/** @param {DatabaseSync} database @param {string} organizerId @param {string} id */
function readOrganizerApplication(database, organizerId, id) {
  const query = organizerApplicationsQuery(database, true);
  if (!query) return undefined;
  return /** @type {(OrganizerApplication & { accountId: string }) | undefined} */ (
    database.prepare(`${query} AND applications.id = ?`).get(organizerId, id)
  );
}

/** @param {string} organizerId @returns {OrganizerApplication[]} */
export function listOrganizerApplications(organizerId) {
  if (!organizerId) return [];
  return readApplicationDatabase((database) => {
    const query = organizerApplicationsQuery(database);
    if (!query) return [];
    return /** @type {OrganizerApplication[]} */ (database.prepare(`${query} ORDER BY created_at DESC, applications.id DESC`)
      .all(organizerId));
  }) ?? [];
}

/** @param {string} organizerId @param {string} id */
export function getOrganizerApplication(organizerId, id) {
  if (!organizerId) return null;
  return readApplicationDatabase((database) => {
    const row = readOrganizerApplication(database, organizerId, id);
    if (!row) return null;
    const { accountId, ...application } = row;
    const snapshot = readApplicationPortfolio(database, id, accountId);
    return { ...application, portfolio: snapshot ? { bio: snapshot.bio, photos: snapshot.photos } : null };
  }) ?? null;
}

/** @param {string} organizerId @param {string} id @param {string} photoId */
export function getOrganizerApplicationPhoto(organizerId, id, photoId) {
  if (!organizerId) return undefined;
  return readApplicationDatabase((database) => {
    const application = readOrganizerApplication(database, organizerId, id);
    return application ? readApplicationPortfolioPhoto(database, id, photoId, application.accountId) : undefined;
  });
}

/**
 * @param {string} organizerId The active organizer from the verified server session.
 * @param {string} id
 * @param {number} revision
 * @param {ApplicationDecision} decision
 * @returns {"saved" | "conflict" | "missing"}
 */
export function decideOrganizerApplication(organizerId, id, revision, decision) {
  if (!organizerId || !existsSync(databasePath())) return "missing";
  if (decision !== "accepted" && decision !== "rejected") return "conflict";
  const database = openWritableDatabase();
  try {
    return inApplicationWriteTransaction(database, () => {
      const request = readOrganizerApplication(database, organizerId, id);
      if (!request) return "missing";
      if (request.status !== "submitted" || request.revision !== revision) return "conflict";

      addMissingColumn(database, "applications", "revision");
      database.exec(`
        CREATE TABLE IF NOT EXISTS application_decisions (
          application_id TEXT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
          decision TEXT NOT NULL CHECK (decision IN ('accepted', 'rejected')),
          decided_by TEXT NOT NULL,
          decided_at TEXT NOT NULL
        ) STRICT;
      `);
      const result = database.prepare("UPDATE applications SET revision = revision + 1 WHERE id = ? AND revision = ?")
        .run(id, revision);
      if (!result.changes) return "conflict";
      database.prepare(`
        INSERT INTO application_decisions (application_id, decision, decided_by, decided_at) VALUES (?, ?, ?, ?)
      `).run(id, decision, organizerId, new Date().toISOString());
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
             created_at AS createdAt, ${requestStatusColumn(database, "applications")} AS status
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
        revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
        status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'withdrawn'))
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
             created_at AS createdAt, ${requestStatusColumn(database, "model_inquiries")} AS status
      FROM model_inquiries ORDER BY created_at DESC, id DESC
    `).all();
  } finally {
    database.close();
  }
}

/**
 * @typedef {{ id: string, title: string, createdAt: string, kind: AccountRequestKind, targetId: string, status: AccountRequestStatus, hasPortfolio: boolean }} AccountActivity
 */

/**
 * @param {string} accountId The ID from the verified server session.
 * @returns {AccountActivity[]}
 */
export function listAccountActivity(accountId) {
  if (!accountId) return [];
  return readApplicationDatabase((database) => {
    const applications = hasColumn(database, "applications", "account_id") ? database.prepare(`
      SELECT id, target_title AS title, target_id AS targetId, created_at AS createdAt, kind,
             ${requestStatusColumn(database, "applications")} AS status, ${portfolioPresenceExpression(database)} AS hasPortfolio
      FROM applications WHERE account_id = ?
    `).all(accountId).map(({ hasPortfolio, ...application }) => ({ ...application, hasPortfolio: Boolean(hasPortfolio) })) : [];
    const inquiries = hasColumn(database, "model_inquiries", "account_id") ? database.prepare(`
      SELECT id, model_name AS title, model_slug AS targetId, created_at AS createdAt, 'model-inquiry' AS kind,
             ${requestStatusColumn(database, "model_inquiries")} AS status
      FROM model_inquiries WHERE account_id = ?
    `).all(accountId).map((inquiry) => ({ ...inquiry, hasPortfolio: false })) : [];

    const activity = /** @type {AccountActivity[]} */ ([...applications, ...inquiries]);
    return activity.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id));
  }) ?? [];
}
