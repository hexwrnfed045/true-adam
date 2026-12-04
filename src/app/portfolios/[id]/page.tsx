import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { findPublicPortfolio } from "@/lib/server/portfolios";
import "@/components/models/public-portfolios.css";

export const metadata = { title: "Портфолио участника" };

export default async function PublicPortfolioPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const portfolio = findPublicPortfolio(id);
  if (!portfolio) notFound();
  return <main id="main-content" className="page-shell">
    <Link href="/portfolios" className="text-link">← Портфолио участников</Link>
    <header className="page-heading">
      <h1>{portfolio.displayName}</h1>
      {(portfolio.specialty || portfolio.city) && <p>{[portfolio.specialty, portfolio.city].filter(Boolean).join(" · ")}</p>}
    </header>
    {portfolio.description && <p className="public-portfolio-bio">{portfolio.description}</p>}
    <ul className="public-portfolio-grid" aria-label="Фотографии портфолио">
      {portfolio.photos.map((photoId, index) => <li key={photoId}>
        <Image className="public-portfolio-photo" src={`/api/portfolio/photos/${photoId}/`}
          alt={`${portfolio.displayName}, фото ${index + 1}`} width={600} height={750} unoptimized />
      </li>)}
    </ul>
  </main>;
}
