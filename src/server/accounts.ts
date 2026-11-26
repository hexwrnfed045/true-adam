import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { selectableAccountRoles } from "@/data/account-roles";
import {
  clearLoginAttempts,
  findAccountLogin,
  insertAccount,
  takeLoginAttempt,
  updateStoredProfile,
} from "./account-store.mjs";

const maxNameLength = 100;
const maxBioLength = 1200;
const minPasswordLength = 15;
const maxPasswordLength = 128;
const keyLength = 64;
const scryptParams = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const passwordHashFormat = /^scrypt-v1:([0-9a-f]{32}):([0-9a-f]{128})$/;
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

type AccountRole = { id: string; status: "active" | "pending" };
type Registration = { ok: true; id: string } | { ok: false; error: string };

function cleanName(value: unknown) {
  if (typeof value !== "string") return "";
  const name = value.trim();
  return name.length <= maxNameLength ? name : "";
}

function cleanEmail(value: unknown) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  return email.length <= 254 && emailPattern.test(email) ? email : "";
}

function validPassword(value: unknown): value is string {
  if (typeof value !== "string" || value.length > maxPasswordLength * 2) return false;
  const length = Array.from(value).length;
  return length >= minPasswordLength && length <= maxPasswordLength;
}

function requestedAccountRoles(values: readonly unknown[]): AccountRole[] | null {
  if (values.length > selectableAccountRoles.length) return null;
  const roles: AccountRole[] = [{ id: "viewer", status: "active" }];
  for (const value of new Set(values)) {
    const role = selectableAccountRoles.find(({ id }) => id === value);
    if (!role) return null;
    roles.push({ id: role.id, status: role.status });
  }
  return roles;
}

function derivePasswordKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keyLength, scryptParams, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function registerAccount(
  fullName: unknown,
  emailAddress: unknown,
  password: unknown,
  selectedRoles: readonly unknown[],
): Promise<Registration> {
  const name = cleanName(fullName);
  const email = cleanEmail(emailAddress);
  const roles = requestedAccountRoles(selectedRoles);
  if (!name) return { ok: false, error: "Укажите имя длиной до 100 символов." };
  if (!email) return { ok: false, error: "Укажите действительный адрес электронной почты." };
  if (!validPassword(password)) return { ok: false, error: "Используйте пароль длиной от 15 до 128 символов." };
  if (!roles) return { ok: false, error: "Выберите роли из списка." };

  const salt = randomBytes(16);
  const key = await derivePasswordKey(password, salt);
  const passwordHash = `scrypt-v1:${salt.toString("hex")}:${key.toString("hex")}`;
  const id = randomUUID();
  return insertAccount({ id, name, email, passwordHash, roles })
    ? { ok: true, id }
    : { ok: false, error: "Не удалось создать аккаунт. Проверьте данные или попробуйте войти." };
}

export async function authenticateAccount(emailAddress: unknown, password: unknown): Promise<string | null> {
  const email = cleanEmail(emailAddress);
  if (!email || !validPassword(password)) return null;

  const emailKey = createHash("sha256").update(email).digest("hex");
  if (!takeLoginAttempt(emailKey, 10, 15 * 60 * 1000)) return null;

  const account = findAccountLogin(email);
  const stored = account ? passwordHashFormat.exec(account.passwordHash) : null;
  const salt = stored ? Buffer.from(stored[1], "hex") : Buffer.alloc(16);
  const expected = stored ? Buffer.from(stored[2], "hex") : Buffer.alloc(keyLength);
  const actual = await derivePasswordKey(password, salt);
  if (!timingSafeEqual(actual, expected) || !account || !stored) return null;
  clearLoginAttempts(emailKey);
  return account.id;
}

export function updateAccountProfile(id: string, nameValue: unknown, bioValue: unknown): boolean {
  const name = cleanName(nameValue);
  if (!name || typeof bioValue !== "string") return false;
  const bio = bioValue.trim();
  return bio.length <= maxBioLength && updateStoredProfile(id, name, bio);
}
