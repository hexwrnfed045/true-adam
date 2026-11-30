import { getCurrentAccount } from "@/server/session";

export async function getOrganizerAccount() {
  const account = await getCurrentAccount();
  return account?.roles.some(({ id, status }) => id === "organizer" && status === "active") ? account : null;
}
