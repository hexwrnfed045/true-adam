"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAccount } from "@/server/session";
import { deleteProfilePhoto } from "@/server/profile-media";

export async function removeProfilePhoto(_previous: string, data: FormData): Promise<string> {
  const account = await getCurrentAccount();
  if (!account) return "Войдите, чтобы изменить фотографии профиля.";

  const id = data.get("id");
  if (typeof id !== "string") return "Не удалось определить фотографию.";

  try {
    deleteProfilePhoto(account.id, id);
  } catch {
    return "Не удалось удалить фотографию. Попробуйте ещё раз.";
  }
  revalidatePath("/profile");
  revalidatePath("/profile/edit");
  return "";
}
