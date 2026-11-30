import { accountTransaction, withAccountDatabase } from "./account-store.mjs";

/** @typedef {import("node:sqlite").DatabaseSync} DatabaseSync */
/** @typedef {{ id: string | null, name: string, email: string | null }} AdminActor */
/** @typedef {{ action: string, reason?: unknown }} UserChange */
/** @typedef {{ search?: string, role?: string, status?: string, page?: string | number }} UserFilters */
/** @typedef {{ id: string, name: string, email: string, role: "admin" | "user", isBlocked: boolean, blockedReason: string | null, createdAt: number }} AdminUser */

const usersPerPage = 20;
const auditEntriesPerPage = 25;

export class AdminError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.name = "AdminError";
    this.status = status;
  }
}

/** @param {DatabaseSync} db @param {string} actorId */
export function assertActiveAdmin(db, actorId) {
  const row = db.prepare(`
    SELECT id, name, email FROM accounts WHERE id = ? AND role = 'admin' AND is_blocked = 0
  `).get(actorId);
  if (!row) throw new AdminError(403, "Доступ разрешён только администраторам.");
  return { id: String(row.id), name: String(row.name), email: String(row.email) };
}

/**
 * @param {DatabaseSync} db
 * @param {AdminActor} actor
 * @param {string} action
 * @param {string} targetType
 * @param {string} targetId
 * @param {string | null} [details]
 */
export function writeAdminAudit(db, actor, action, targetType, targetId, details = null) {
  db.prepare(`
    INSERT INTO admin_audit (actor_id, actor_name, actor_email, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(actor.id, actor.name, actor.email, action, targetType, targetId, details, Date.now());
}

/** @param {number} total @param {number} perPage @param {number | string | undefined} requestedPage */
function pagination(total, perPage, requestedPage) {
  const totalPages = Math.max(1, Math.ceil(total / perPage));
  const requested = Number(requestedPage);
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(totalPages, requested)) : 1;
  return { page, totalPages, total };
}

/** @param {string} actorId @param {UserFilters} [filters] @returns {{ items: AdminUser[], page: number, totalPages: number, total: number }} */
export function listAdminUsers(actorId, filters = {}) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    assertActiveAdmin(db, actorId);
    const search = filters.search?.trim().slice(0, 200).toLocaleLowerCase("ru") ?? "";
    const where = [];
    const values = [];
    if (search) {
      db.function("admin_search_text", { deterministic: true }, (value) => String(value).toLocaleLowerCase("ru"));
      where.push("(instr(admin_search_text(name), ?) > 0 OR instr(lower(email), ?) > 0)");
      values.push(search, search);
    }
    if (filters.role === "admin" || filters.role === "user") {
      where.push("role = ?");
      values.push(filters.role);
    }
    if (filters.status === "active" || filters.status === "blocked") {
      where.push("is_blocked = ?");
      values.push(filters.status === "blocked" ? 1 : 0);
    }

    const condition = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total = Number(db.prepare(`SELECT COUNT(*) AS total FROM accounts ${condition}`).get(...values)?.total);
    const page = pagination(total, usersPerPage, filters.page);
    const items = db.prepare(`
      SELECT id, name, email, role, is_blocked, blocked_reason, created_at
      FROM accounts ${condition}
      ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    `).all(...values, usersPerPage, (page.page - 1) * usersPerPage).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      role: /** @type {"admin" | "user"} */ (row.role),
      isBlocked: row.is_blocked === 1,
      blockedReason: typeof row.blocked_reason === "string" ? row.blocked_reason : null,
      createdAt: Number(row.created_at),
    }));
    return { items, ...page };
  }, { readOnly: true }));
}

/** @param {string} actorId @param {{page?: number | string}} [filters] */
export function listAdminAudit(actorId, filters = {}) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    assertActiveAdmin(db, actorId);
    const total = Number(db.prepare("SELECT COUNT(*) AS total FROM admin_audit").get()?.total);
    const page = pagination(total, auditEntriesPerPage, filters.page);
    const items = db.prepare(`
      SELECT id, actor_id, actor_name, actor_email, action, target_type, target_id, details, created_at
      FROM admin_audit ORDER BY id DESC LIMIT ? OFFSET ?
    `).all(auditEntriesPerPage, (page.page - 1) * auditEntriesPerPage).map((row) => ({
      id: Number(row.id),
      actorId: typeof row.actor_id === "string" ? row.actor_id : null,
      actorName: String(row.actor_name),
      actorEmail: typeof row.actor_email === "string" ? row.actor_email : null,
      action: String(row.action),
      targetType: String(row.target_type),
      targetId: String(row.target_id),
      details: typeof row.details === "string" ? row.details : null,
      createdAt: Number(row.created_at),
    }));
    return { items, ...page };
  }, { readOnly: true }));
}

/** @param {DatabaseSync} db @param {string} targetId */
function requireOtherActiveAdmin(db, targetId) {
  const other = db.prepare(`
    SELECT 1 FROM accounts WHERE role = 'admin' AND is_blocked = 0 AND id <> ? LIMIT 1
  `).get(targetId);
  if (!other) throw new AdminError(409, "Должен остаться хотя бы один действующий администратор.");
}

/** @param {DatabaseSync} db @param {AdminActor} actor @param {string} targetId @param {UserChange} change */
export function updateAdminUserInTransaction(db, actor, targetId, { action, reason }) {
  const target = db.prepare("SELECT name, email, role, is_blocked, blocked_reason FROM accounts WHERE id = ?")
    .get(targetId);
  if (!target) throw new AdminError(404, "Пользователь не найден.");

  const label = `${target.name} (${target.email})`;
  switch (action) {
    case "grant":
      if (target.role === "admin") return false;
      db.prepare("UPDATE accounts SET role = 'admin' WHERE id = ?").run(targetId);
      writeAdminAudit(db, actor, "grant_admin", "user", targetId, label);
      return true;
    case "revoke":
      if (actor.id === targetId) throw new AdminError(409, "Нельзя снять роль администратора с себя.");
      if (target.role === "user") return false;
      if (!target.is_blocked) requireOtherActiveAdmin(db, targetId);
      db.prepare("UPDATE accounts SET role = 'user' WHERE id = ?").run(targetId);
      writeAdminAudit(db, actor, "revoke_admin", "user", targetId, label);
      return true;
    case "block": {
      const trimmed = typeof reason === "string" ? reason.trim() : "";
      if (!trimmed || trimmed.length > 500) {
        throw new AdminError(400, "Укажите причину блокировки длиной до 500 символов.");
      }
      if (target.is_blocked && target.blocked_reason === trimmed) return false;
      if (target.role === "admin" && !target.is_blocked) requireOtherActiveAdmin(db, targetId);
      db.prepare("UPDATE accounts SET is_blocked = 1, blocked_reason = ? WHERE id = ?").run(trimmed, targetId);
      db.prepare("DELETE FROM account_sessions WHERE account_id = ?").run(targetId);
      writeAdminAudit(db, actor, "block_user", "user", targetId, `${label} · ${trimmed}`);
      return true;
    }
    case "unblock":
      if (!target.is_blocked) return false;
      db.prepare("UPDATE accounts SET is_blocked = 0, blocked_reason = NULL WHERE id = ?").run(targetId);
      writeAdminAudit(db, actor, "unblock_user", "user", targetId, label);
      return true;
    default:
      throw new AdminError(400, "Неизвестное действие.");
  }
}

/** @param {string} actorId @param {string} targetId @param {UserChange} change */
export function updateAdminUser(actorId, targetId, change) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    const actor = assertActiveAdmin(db, actorId);
    return updateAdminUserInTransaction(db, actor, targetId, change);
  }));
}

/** @param {string} email @param {string} terminalOperator */
export function grantAdminByEmail(email, terminalOperator) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    const target = db.prepare("SELECT id FROM accounts WHERE email = ?").get(email);
    if (!target) throw new AdminError(404, "Пользователь с такой почтой не найден.");
    const actor = { id: null, email: null, name: terminalOperator };
    return updateAdminUserInTransaction(db, actor, String(target.id), { action: "grant" });
  }));
}
