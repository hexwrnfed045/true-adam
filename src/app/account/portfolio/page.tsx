import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PublicPortfolioEditor } from "@/components/models/public-portfolio-editor";
import { sessionUser } from "@/lib/server/auth";
import { readPortfolioDraft } from "@/lib/server/portfolios";

export const metadata = { title: "Моё публичное портфолио", robots: { index: false, follow: false } };

export default async function AccountPortfolioPage() {
  const user = sessionUser({ headers: await headers() });
  if (!user) redirect("/login?next=%2Faccount%2Fportfolio%2F");
  const draft = user.role === "model" ? readPortfolioDraft(user.id) : null;
  return <main id="main-content" className="page-shell">
    <Link className="text-link" href="/account">← Мой кабинет</Link>
    <header className="page-heading">
      <h1>Публичное портфолио</h1>
      {user.role === "model" && <p>Подготовьте свою карточку и поделитесь ссылкой после публикации.</p>}
    </header>
    {user.role === "model" ? <PublicPortfolioEditor key={`${user.id}:${draft?.version ?? 0}`} ownerId={user.id}
      initial={draft} defaults={{ displayName: user.name, city: user.city, specialty: "", description: "" }} /> : (
      <div className="empty-state">
        <h2>Редактор доступен аккаунту модели</h2>
        <Link className="button button-dark" href="/portfolios">Посмотреть портфолио</Link>
      </div>
    )}
  </main>;
}
