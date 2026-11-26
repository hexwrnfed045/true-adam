"use server";

import { revalidatePath } from "next/cache";
import { InvalidApplicationPortfolioError, saveApplication } from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";
import { getRunwayProgramEntry } from "@/data/program";
import { applicationDirections } from "../application-directions";
import { readRequestContact } from "../request-fields";
import { programTarget } from "./program-target";

export type ApplicationState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "saved"; id: string; account: boolean };

export async function submitApplication(
  targetId: string,
  _previousState: ApplicationState,
  formData: FormData,
): Promise<ApplicationState> {
  const event = getRunwayProgramEntry(targetId);
  const target = event?.canApply ? programTarget(event) : applicationDirections.find((option) => option.targetId === targetId);
  if (!target || !(formData instanceof FormData)) {
    return { status: "error", message: "Приём заявок по этому варианту недоступен. Проверьте программу и выберите открытое мероприятие." };
  }

  const contact = readRequestContact(formData);
  if (!contact.ok) return { status: "error", message: contact.message };
  const { name, email } = contact;

  try {
    const account = await getCurrentAccount();
    const attaching = formData.get("attachPortfolio") === "yes";
    if (!account && (attaching || formData.get("accountForm") === "yes")) {
      return { status: "error", message: "Войдите заново в аккаунт и повторите отправку." };
    }

    let portfolio: { name: string; bio: string; photoIds: string[] } | undefined;
    if (attaching) {
      const bio = formData.get("portfolioBio");
      const photoIds = formData.getAll("photoIds");
      if (typeof bio !== "string" || !photoIds.every((id): id is string => typeof id === "string")) {
        return { status: "error", message: "Проверьте описание и выбранные фотографии." };
      }
      portfolio = { name, bio, photoIds };
    }
    const id = saveApplication({
      targetId: target.targetId,
      targetTitle: event ? `[Демо] ${target.destination}` : target.destination,
      kind: target.kind,
      name,
      email,
    }, account?.id, portfolio);
    if (account) revalidatePath("/profile");
    return { status: "saved", id, account: Boolean(account) };
  } catch (error) {
    if (error instanceof InvalidApplicationPortfolioError) {
      return {
        status: "error",
        message: error.reason === "photos"
          ? "Добавьте описание или выберите доступные фотографии профиля и повторите отправку."
          : "Укажите описание длиной до 1200 символов.",
      };
    }
    console.error("Failed to save a Runway Models application");
    return { status: "error", message: "Не удалось сохранить данные. Попробуйте отправить их ещё раз." };
  }
}
