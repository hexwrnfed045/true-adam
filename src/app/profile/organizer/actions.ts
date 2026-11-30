"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { decideOrganizerApplication } from "@/server/application-store.mjs";
import { getOrganizerAccount } from "./account";

export async function decideRequest(id: string, revision: number, fields: FormData) {
  const account = await getOrganizerAccount();
  if (!account || typeof id !== "string" || !Number.isSafeInteger(revision) || revision < 0) notFound();

  const path = `/profile/organizer/requests/${encodeURIComponent(id)}`;
  const decision = fields instanceof FormData ? fields.get("decision") : null;
  if (decision !== "accepted" && decision !== "rejected") redirect(`${path}?result=error`);

  let result: ReturnType<typeof decideOrganizerApplication>;
  try {
    result = decideOrganizerApplication(account.id, id, revision, decision);
  } catch {
    console.error("Failed to save an organizer decision");
    redirect(`${path}?result=error`);
  }

  if (result === "missing") notFound();
  if (result === "conflict") redirect(`${path}?result=conflict`);

  revalidatePath("/profile/organizer");
  revalidatePath(path);
  revalidatePath("/profile");
  revalidatePath(`/profile/requests/${encodeURIComponent(id)}`);
  revalidatePath(`/profile/requests/${encodeURIComponent(id)}/edit`);
  redirect(`${path}?result=saved`);
}
