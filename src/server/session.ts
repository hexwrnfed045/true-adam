import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { deleteSession, findSessionAccount, insertSession } from "./account-store.mjs";

export const sessionCookie = "runway_session";
const sessionMaxAge = 7 * 24 * 60 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

function hashSessionToken(token: string | undefined) {
  return token && tokenPattern.test(token)
    ? createHash("sha256").update(token).digest("hex")
    : null;
}

export function getAccountForSessionToken(token: string | undefined) {
  const hash = hashSessionToken(token);
  return hash ? findSessionAccount(hash) : null;
}

export async function getCurrentAccount() {
  const store = await cookies();
  return getAccountForSessionToken(store.get(sessionCookie)?.value);
}

export async function startAccountSession(accountId: string) {
  const [store, requestHeaders] = await Promise.all([cookies(), headers()]);
  const previousHash = hashSessionToken(store.get(sessionCookie)?.value);
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  const host = requestHeaders.get("host") ?? "";
  const scheme = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();

  const result = insertSession(hash, accountId, Date.now() + sessionMaxAge * 1000, previousHash);
  if (result.status !== "started") return result;

  store.set(sessionCookie, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: !loopbackHost.test(host) || scheme === "https",
    path: "/",
    maxAge: sessionMaxAge,
  });
  return result;
}

export async function endAccountSession() {
  const store = await cookies();
  const hash = hashSessionToken(store.get(sessionCookie)?.value);
  try {
    if (hash) deleteSession(hash);
  } finally {
    store.delete(sessionCookie);
  }
}
