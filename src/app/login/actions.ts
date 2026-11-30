"use server";

import { redirect } from "next/navigation";
import { authenticateAccount, registerAccount } from "@/server/accounts";
import { endAccountSession, startAccountSession } from "@/server/session";
import { applicationReturnPath } from "./return-path";

export type AuthState = { error: string };

export async function login(_state: AuthState, fields: FormData): Promise<AuthState> {
  const rejected = { error: "Неверная почта или пароль." };
  if (!(fields instanceof FormData)) return rejected;

  try {
    const id = await authenticateAccount(fields.get("email"), fields.get("password"));
    if (!id) return rejected;
    const session = await startAccountSession(id);
    if (session.status === "blocked") {
      const message = "Ваш аккаунт заблокирован";
      return { error: session.reason ? `${message}. Причина: ${session.reason}` : `${message}.` };
    }
    if (session.status !== "started") return rejected;
  } catch {
    console.error("Runway Models login failed");
    return { error: "Не удалось войти. Попробуйте позже." };
  }

  redirect(applicationReturnPath(fields.get("returnTo")) ?? "/profile");
}

export async function register(_state: AuthState, fields: FormData): Promise<AuthState> {
  const rejected = { error: "Не удалось создать аккаунт. Проверьте данные или попробуйте войти." };
  if (!(fields instanceof FormData)) return rejected;

  try {
    const result = await registerAccount(
      fields.get("name"),
      fields.get("email"),
      fields.get("password"),
      fields.getAll("roles"),
    );
    if (!result.ok) return { error: result.error };
    if ((await startAccountSession(result.id)).status !== "started") {
      return { error: "Аккаунт создан. Попробуйте войти." };
    }
  } catch {
    console.error("Runway Models registration failed");
    return rejected;
  }

  redirect(applicationReturnPath(fields.get("returnTo")) ?? "/profile");
}

export async function logout() {
  try {
    await endAccountSession();
  } catch {
    console.error("Runway Models session revocation failed");
  }
  redirect("/login");
}
