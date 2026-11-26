import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "@/server/session";
import { getPortfolioDefaults } from "@/server/portfolio-defaults";
import { listProfileMedia } from "@/server/profile-media";
import { PortfolioEditor } from "./portfolio-editor";
import "../profile.css";

export const metadata: Metadata = { title: "Портфолио для заявок | Runway Models" };

export default async function ApplicationPortfolioSettings() {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const { photos } = listProfileMedia(account.id);
  return (
    <main className="account-editor runway-page">
      <Link className="account-back" href="/profile">← В профиль</Link>
      <h1>Портфолио для заявок</h1>
      <p className="portfolio-editor-intro">Подготовьте представление и выберите фотографии. Перед отправкой вы сможете изменить их для конкретного проекта.</p>
      <PortfolioEditor photos={photos} initial={getPortfolioDefaults(account, photos)} />
    </main>
  );
}
