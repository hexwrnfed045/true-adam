"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/server/session";
import { listProfileMedia } from "@/server/profile-media";
import { writePortfolioDefaults } from "@/server/account-store.mjs";

export async function savePortfolioDefaults(_previous: string, fields: FormData) {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const bio = fields.get("bio");
  if (typeof bio !== "string" || bio.trim().length > 1200) return "Сократите представление до 1200 символов.";
  const ids = fields.getAll("photoIds");
  try {
    const available = listProfileMedia(account.id).photos;
    const chosen = available.map(photo => photo.id).filter(id => ids.includes(id));
    if (chosen.length !== ids.length) return "Список кадров изменился. Обновите страницу и проверьте выбор.";
    writePortfolioDefaults(account.id, bio.trim(), chosen);
  } catch {
    return "Не удалось сохранить портфолио. Попробуйте ещё раз.";
  }
  revalidatePath("/profile/portfolio");
  revalidatePath("/apply");
  redirect("/profile?portfolio=saved");
}
