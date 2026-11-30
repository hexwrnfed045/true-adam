"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getAccountRequestForEdit, withdrawAccountRequest } from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";

export async function withdrawRequest(id: string, revision: number) {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");

  const requestPath = `/profile/requests/${encodeURIComponent(id)}`;
  let result: ReturnType<typeof withdrawAccountRequest>;
  try {
    result = withdrawAccountRequest(account.id, id, revision);
  } catch {
    console.error("Failed to withdraw a Runway Models request");
    redirect(`${requestPath}?withdrawal=error`);
  }

  if (result === "missing") notFound();
  if (result === "conflict") {
    const request = getAccountRequestForEdit(account.id, id);
    if (!request) notFound();
    if (request.status !== "withdrawn") redirect(`${requestPath}?withdrawal=conflict`);
  }

  revalidatePath("/profile");
  revalidatePath(requestPath);
  revalidatePath(`${requestPath}/edit`);
  redirect(requestPath);
}
