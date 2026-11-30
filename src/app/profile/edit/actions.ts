"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/server/session";
import { updateAccountProfile } from "@/server/accounts";

export async function editProfile(_previous: string, data: FormData): Promise<string> {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const name = data.get("name");
  const bio = data.get("bio");
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) return "Укажите имя длиной до 100 символов.";
  if (typeof bio !== "string" || bio.trim().length > 1200) return "Сократите описание до 1200 символов.";
  try {
    if (!updateAccountProfile(account.id, name, bio)) return "Не удалось сохранить профиль. Обновите страницу и попробуйте ещё раз.";
  } catch {
    return "Не удалось сохранить профиль. Попробуйте ещё раз.";
  }
  revalidatePath("/profile");
  redirect("/profile");
}
