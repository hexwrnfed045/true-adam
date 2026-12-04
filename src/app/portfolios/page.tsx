import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { listPublicPortfolios } from "@/lib/server/portfolios";
import "@/components/models/public-portfolios.css";

export const metadata = { title: "Портфолио участников", description: "Модели Runway, которые открыли свои портфолио для посетителей сайта." };

export default async function PublicPortfoliosPage() {
  await connection();
  const portfolios = listPublicPortfolios();
  return <main id="main-content" className="page-shell">
    <Link href="/models" className="text-link">← К каталогу моделей</Link>
    <header className="page-heading"><h1>Портфолио участников</h1></header>
    {portfolios.length ? <ul className="public-portfolio-grid">
      {portfolios.map(({ id, displayName, city, specialty, photos }) => <li key={id}>
        <Link className="public-portfolio-card" href={`/portfolios/${id}/`}>
          {photos[0] && <Image className="public-portfolio-photo" src={`/api/portfolio/photos/${photos[0]}/`}
            alt="" width={400} height={500} unoptimized />}
          <h2>{displayName}</h2>
          {(specialty || city) && <p className="muted">{[specialty, city].filter(Boolean).join(" · ")}</p>}
        </Link>
      </li>)}
    </ul> : <div className="empty-state">
      <h2>Опубликованных портфолио пока нет</h2>
      <Link href="/account/portfolio" className="button button-dark">Моё портфолио</Link>
    </div>}
  </main>;
}
