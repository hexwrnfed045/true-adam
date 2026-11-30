import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { database } from "./db";
import { ApiFailure, digest } from "./http";
import type { ProfileFields, User, UserRole } from "@/types/api";
import { canModerate } from "../roles";
const scryptAsync = promisify(scrypt);
const COOKIE = "runway-session";
const SESSION_AGE = 30 * 24 * 60 * 60;
type UserRow = Omit<ProfileFields, "birthDate"> & {
  id: string; name: string; email: string; city: string; role: UserRole;
  created_at: string; password_hash: string; birth_date: string;
  is_blocked: 0 | 1; blocked_reason: string | null;
};
export function publicUser(row: UserRow): User {
  return {
    id: row.id, name: row.name, email: row.email, city: row.city, role: row.role, createdAt: row.created_at,
    isBlocked: row.is_blocked === 1, blockedReason: row.blocked_reason,
  };
}
export function ownUser(row: UserRow): User {
  return {
    ...publicUser(row),
    phone: row.phone,
    birthDate: row.birth_date,
    height: row.height,
    chest: row.chest,
    waist: row.waist,
    hips: row.hips,
    experience: row.experience,
  };
}
export function userByEmail(email: string) { return database().prepare("SELECT * FROM users WHERE email=? COLLATE NOCASE").get(email) as UserRow | undefined; }
export function userById(id: string) { return database().prepare("SELECT * FROM users WHERE id=?").get(id) as UserRow | undefined; }
export async function hashPassword(password: string) { const salt = randomBytes(16).toString("hex"); const key = await scryptAsync(password, salt, 64) as Buffer; return `scrypt$${salt}$${key.toString("hex")}`; }
export async function verifyPassword(password: string, stored?: string) {
  const parts = stored?.split("$"); const valid = parts?.length === 3 && parts[0] === "scrypt" && /^[a-f0-9]{32}$/.test(parts[1]) && /^[a-f0-9]{128}$/.test(parts[2]);
  const key = await scryptAsync(password, valid ? parts![1] : "runway-nonexistent-account-salt", 64) as Buffer;
  return !!valid && timingSafeEqual(key, Buffer.from(parts![2], "hex"));
}
export function requestToken(request: Pick<Request, "headers">) {
  const cookie = request.headers.get("cookie") || "";
  const value = cookie.split(";").map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return value && /^[a-zA-Z0-9_-]{43}$/.test(value) ? value : null;
}
export function sessionUser(request: Pick<Request, "headers">): User | null {
  const token = requestToken(request); if (!token) return null;
  const db = database();
  const tokenHash = digest(token);
  const row = db.prepare(`
    SELECT users.*, sessions.expires_at FROM sessions JOIN users ON users.id=sessions.user_id
    WHERE token_hash=? AND users.is_blocked=0
  `).get(tokenHash) as (UserRow & { expires_at: number }) | undefined;
  if (!row) return null;
  if (row.expires_at <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash=?").run(tokenHash);
    return null;
  }
  return ownUser(row);
}
export function requireUser(request: Request) { const user = sessionUser(request); if (!user) throw new ApiFailure(401, "Войдите в аккаунт, чтобы продолжить."); return user; }
export function requireAdmin(request: Pick<Request, "headers">) {
  const user = sessionUser(request);
  if (user?.role !== "admin") throw new ApiFailure(403, "Недостаточно прав.");
  return user;
}
export function requireModerator(request: Request) { const user = requireUser(request); if (!canModerate(user.role)) throw new ApiFailure(403, "Недостаточно прав для модерации."); return user; }
export function assertActiveAdmin(userId: string) {
  const user = userById(userId);
  if (user?.role !== "admin" || user.is_blocked) throw new ApiFailure(403, "Недостаточно прав.");
  return user;
}
function requireAvailableAccount(user: UserRow | undefined) {
  if (!user) throw new ApiFailure(401, "Войдите в аккаунт, чтобы продолжить.");
  if (user.is_blocked) {
    const reason = user.blocked_reason ? ` Причина: ${user.blocked_reason}` : "";
    throw new ApiFailure(403, `Ваш аккаунт заблокирован.${reason}`);
  }
  return user;
}
export function createSession(userId: string, request: Request) {
  requireAvailableAccount(userById(userId));
  deleteSession(request); const token = randomBytes(32).toString("base64url"); const now = Date.now();
  database().prepare("DELETE FROM sessions WHERE expires_at<=?").run(now);
  database().prepare("INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)").run(digest(token), userId, now + SESSION_AGE * 1000, new Date(now).toISOString()); return token;
}
export function deleteSession(request: Request) { const token = requestToken(request); if (token) database().prepare("DELETE FROM sessions WHERE token_hash=?").run(digest(token)); }
export function sessionCookie(request: Request, token: string | null) { return `${COOKIE}=${token || ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_AGE : 0}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`; }

function targetUser(id: string) {
  const user = userById(id);
  if (!user) throw new ApiFailure(404, "Пользователь не найден.");
  return user;
}

function requireAnotherAdmin(user: UserRow) {
  const other = database().prepare(`
    SELECT 1 FROM users WHERE role='admin' AND id<>? AND (?=1 OR is_blocked=0) LIMIT 1
  `).get(user.id, user.is_blocked);
  if (!other) throw new ApiFailure(409, "Должен остаться хотя бы один действующий администратор.");
}

// Call these updates inside a transaction so role protection, audit and session revocation stay consistent.
export function updateUserRole(actorId: string, id: string, role: UserRole) {
  assertActiveAdmin(actorId);
  const user = targetUser(id);
  if (user.role === "admin" && role !== "admin") {
    if (id === actorId) throw new ApiFailure(409, "Нельзя снять роль администратора с себя.");
    requireAnotherAdmin(user);
  }
  if (user.role === role) return publicUser(user);

  const db = database();
  db.prepare("UPDATE users SET role=? WHERE id=?").run(role, id);
  db.prepare("INSERT INTO audit_log(actor_id,action,target_id,at,details) VALUES(?,?,?,?,?)")
    .run(actorId, "user.role", id, new Date().toISOString(), role);
  return publicUser({ ...user, role });
}

export function updateUserBlock(actorId: string, id: string, reason: string | null) {
  assertActiveAdmin(actorId);
  const user = targetUser(id);
  const blockedReason = reason === null ? null : reason.trim();
  if (blockedReason !== null && (!blockedReason || blockedReason.length > 500)) {
    throw new ApiFailure(422, "Укажите причину блокировки длиной до 500 символов.", { reason: "Введите от 1 до 500 символов." });
  }
  const blocked = blockedReason === null ? 0 : 1;
  if (blocked === user.is_blocked && blockedReason === user.blocked_reason) return publicUser(user);
  if (blocked && !user.is_blocked && user.role === "admin") requireAnotherAdmin(user);

  const db = database();
  db.prepare("UPDATE users SET is_blocked=?,blocked_reason=? WHERE id=?").run(blocked, blockedReason, id);
  if (blocked) db.prepare("DELETE FROM sessions WHERE user_id=?").run(id);
  db.prepare("INSERT INTO audit_log(actor_id,action,target_id,at,details) VALUES(?,?,?,?,?)")
    .run(actorId, blocked ? "user.block" : "user.unblock", id, new Date().toISOString(), blockedReason ?? "");
  return publicUser({ ...user, is_blocked: blocked, blocked_reason: blockedReason });
}
