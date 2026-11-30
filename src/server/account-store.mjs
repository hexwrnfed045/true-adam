import { closeSync, mkdirSync, openSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrateCommunitySchema } from "./community-schema.mjs";

/** @typedef {{id: string, status: "active" | "pending"}} AccountRole */
/** @typedef {"user" | "admin"} AccessRole */

function openAccountDatabase() {
  const path = resolve(process.env.RUNWAY_DATA_DIR || ".runway-data", "accounts.sqlite");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  closeSync(openSync(path, "a", 0o600));
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL,
        bio TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS account_roles (
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        role_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active', 'pending')),
        PRIMARY KEY (account_id, role_id)
      );
      CREATE TABLE IF NOT EXISTS account_portfolio_defaults (
        account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
        bio TEXT NOT NULL,
        photo_ids TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS account_sessions (
        token_hash TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS account_sessions_expiry ON account_sessions(expires_at);
      CREATE TABLE IF NOT EXISTS account_login_limits (
        email_key TEXT PRIMARY KEY,
        attempts INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS account_login_limits_expiry ON account_login_limits(expires_at);
    `);
    migrateSelfSelectedRoles(db);
    migrateAdminAccounts(db);
    migrateCommunitySchema(db, accountTransaction);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

/** @template T @param {(db: DatabaseSync) => T} operation */
export function withAccountDatabase(operation) {
  const db = openAccountDatabase();
  try {
    return operation(db);
  } finally {
    db.close();
  }
}

/** @template T @param {DatabaseSync} db @param {() => T} operation @param {{readOnly?: boolean}} [options] */
export function accountTransaction(db, operation, { readOnly = false } = {}) {
  db.exec(readOnly ? "BEGIN" : "BEGIN IMMEDIATE");
  try {
    const result = operation();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** @param {DatabaseSync} db */
function migrateSelfSelectedRoles(db) {
  if (db.prepare("PRAGMA user_version").get()?.user_version !== 0) return;
  accountTransaction(db, () => {
    if (db.prepare("PRAGMA user_version").get()?.user_version !== 0) return;
    db.exec(`
      UPDATE account_roles SET status = 'active'
      WHERE status = 'pending'
        AND role_id IN ('student', 'model', 'organizer', 'brand', 'booker', 'photographer', 'stylist', 'teacher');
      PRAGMA user_version = 1;
    `);
  });
}

/** @param {DatabaseSync} db */
function migrateAdminAccounts(db) {
  if (db.prepare("PRAGMA user_version").get()?.user_version !== 1) return;
  accountTransaction(db, () => {
    if (db.prepare("PRAGMA user_version").get()?.user_version !== 1) return;
    db.exec(`
      ALTER TABLE accounts ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'));
      ALTER TABLE accounts ADD COLUMN is_blocked INTEGER NOT NULL DEFAULT 0 CHECK (is_blocked IN (0, 1));
      ALTER TABLE accounts ADD COLUMN blocked_reason TEXT;
      CREATE INDEX accounts_active_admins ON accounts (id) WHERE role = 'admin' AND is_blocked = 0;
      CREATE INDEX accounts_created ON accounts (created_at DESC, id DESC);
      CREATE TRIGGER accounts_keep_last_admin BEFORE DELETE ON accounts
      WHEN OLD.role = 'admin' AND OLD.is_blocked = 0 AND NOT EXISTS (
        SELECT 1 FROM accounts WHERE role = 'admin' AND is_blocked = 0 AND id <> OLD.id
      )
      BEGIN
        SELECT RAISE(ABORT, 'Cannot delete the last active administrator');
      END;
      CREATE INDEX account_sessions_account ON account_sessions (account_id);
      CREATE TABLE admin_audit (
        id INTEGER PRIMARY KEY,
        actor_id TEXT,
        actor_name TEXT NOT NULL,
        actor_email TEXT,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        details TEXT,
        created_at INTEGER NOT NULL
      );
      PRAGMA user_version = 2;
    `);
  });
}

/** @param {{id: string, name: string, email: string, passwordHash: string, roles: AccountRole[]}} account */
export function insertAccount(account) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    const added = db.prepare(`
      INSERT INTO accounts (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(email) DO NOTHING
    `).run(account.id, account.name, account.email, account.passwordHash, Date.now());
    if (!added.changes) return false;

    const insertRole = db.prepare("INSERT INTO account_roles (account_id, role_id, status) VALUES (?, ?, ?)");
    for (const role of account.roles) {
      insertRole.run(account.id, role.id, role.status);
    }
    return true;
  }));
}

/** @param {string} email @returns {{id: string, passwordHash: string} | null} */
export function findAccountLogin(email) {
  return withAccountDatabase((db) => {
    const row = db.prepare("SELECT id, password_hash AS passwordHash FROM accounts WHERE email = ?").get(email);
    return row ? { id: row.id, passwordHash: row.passwordHash } : null;
  });
}

/** @param {string} email @returns {string | null} */
export function findOrganizerForAssignment(email) {
  return withAccountDatabase((db) => {
    const organizer = db.prepare(`
      SELECT accounts.id
      FROM accounts JOIN account_roles ON account_roles.account_id = accounts.id
      WHERE accounts.email = ? AND account_roles.role_id = 'organizer' AND account_roles.status = 'active'
    `).get(email);
    return typeof organizer?.id === "string" ? organizer.id : null;
  });
}

/** @param {string} id @param {string} name @param {string} bio */
export function updateStoredProfile(id, name, bio) {
  return withAccountDatabase((db) => Boolean(
    db.prepare("UPDATE accounts SET name = ?, bio = ? WHERE id = ?").run(name, bio, id).changes,
  ));
}

/** @param {string} accountId @returns {{bio: string, photoIds: string[]} | null} */
export function readPortfolioDefaults(accountId) {
  return withAccountDatabase((db) => {
    const row = db.prepare("SELECT bio, photo_ids FROM account_portfolio_defaults WHERE account_id = ?").get(accountId);
    return row ? { bio: row.bio, photoIds: JSON.parse(row.photo_ids) } : null;
  });
}

/** @param {string} accountId @param {string} bio @param {string[]} photoIds */
export function writePortfolioDefaults(accountId, bio, photoIds) {
  withAccountDatabase((db) => db.prepare(`
    INSERT INTO account_portfolio_defaults (account_id, bio, photo_ids) VALUES (?, ?, ?)
    ON CONFLICT (account_id) DO UPDATE SET bio = excluded.bio, photo_ids = excluded.photo_ids
  `).run(accountId, bio, JSON.stringify(photoIds)));
}

/**
 * @param {string} tokenHash
 * @param {string} accountId
 * @param {number} expiresAt
 * @param {string | null} previousHash
 * @returns {{status: "started" | "missing"} | {status: "blocked", reason: string | null}}
 */
export function insertSession(tokenHash, accountId, expiresAt, previousHash) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    const account = db.prepare("SELECT is_blocked, blocked_reason FROM accounts WHERE id = ?").get(accountId);
    if (!account) return { status: "missing" };
    if (account.is_blocked) {
      const reason = typeof account.blocked_reason === "string" ? account.blocked_reason : null;
      return { status: "blocked", reason };
    }

    db.prepare("DELETE FROM account_sessions WHERE expires_at <= ?").run(Date.now());
    if (previousHash) db.prepare("DELETE FROM account_sessions WHERE token_hash = ?").run(previousHash);
    db.prepare("INSERT INTO account_sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)")
      .run(tokenHash, accountId, expiresAt);
    return { status: "started" };
  }));
}

/**
 * @param {string} tokenHash
 * @returns {{id: string, name: string, email: string, bio: string, role: AccessRole, roles: AccountRole[]} | null}
 */
export function findSessionAccount(tokenHash) {
  return withAccountDatabase((db) => {
    const row = db.prepare(`
      SELECT a.id, a.name, a.email, a.bio, a.role
      FROM account_sessions s JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND a.is_blocked = 0
    `).get(tokenHash, Date.now());
    if (!row) return null;

    const roles = db.prepare(`
      SELECT role_id AS id, status FROM account_roles WHERE account_id = ?
      ORDER BY role_id <> 'viewer', role_id
    `).all(row.id).map(({ id, status }) => ({ id, status }));
    return { id: row.id, name: row.name, email: row.email, bio: row.bio, role: row.role, roles };
  });
}

/** @param {string} tokenHash */
export function deleteSession(tokenHash) {
  withAccountDatabase((db) => db.prepare("DELETE FROM account_sessions WHERE token_hash = ?").run(tokenHash));
}

/** @param {string} emailKey @param {number} maxAttempts @param {number} windowMs */
export function takeLoginAttempt(emailKey, maxAttempts, windowMs) {
  return withAccountDatabase((db) => {
    const now = Date.now();
    db.prepare("DELETE FROM account_login_limits WHERE expires_at <= ?").run(now);
    const row = db.prepare(`
      INSERT INTO account_login_limits (email_key, attempts, expires_at) VALUES (?, 1, ?)
      ON CONFLICT(email_key) DO UPDATE SET
        attempts = CASE WHEN account_login_limits.expires_at <= ?
          THEN 1 ELSE MIN(account_login_limits.attempts + 1, ?) END,
        expires_at = CASE WHEN account_login_limits.expires_at <= ?
          THEN excluded.expires_at ELSE account_login_limits.expires_at END
      RETURNING attempts
    `).get(emailKey, now + windowMs, now, maxAttempts + 1, now);
    return row.attempts <= maxAttempts;
  });
}

/** @param {string} emailKey */
export function clearLoginAttempts(emailKey) {
  withAccountDatabase((db) => db.prepare("DELETE FROM account_login_limits WHERE email_key = ?").run(emailKey));
}

