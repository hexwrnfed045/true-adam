import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import { getCurrentAccount } from "@/server/session";
import { AdminPanel } from "./admin-panel";
import { adminSection } from "./admin-navigation";
import "./admin.css";

export const metadata: Metadata = {
  title: "Админ-панель | Runway Models",
  robots: { index: false, follow: false },
};

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const account = await getCurrentAccount();
  if (account?.role !== "admin") forbidden();

  const { section } = await searchParams;
  return <AdminPanel section={adminSection(section)} accountId={account.id} />;
}
