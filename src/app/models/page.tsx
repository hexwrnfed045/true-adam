import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import ModelCatalog from "@/components/models/ModelCatalog";
import { models } from "@/data/models";

export const metadata: Metadata = { title: "Модели", description: "Каталог демонстрационных портфолио. Поиск по имени, городу и направлению, фильтр и сортировка по росту." };

export default function ModelsPage() {
  return (
    <main id="main-content" className="page-shell models-page">
      <header className="page-heading">
        <h1>Модели</h1>
        <p>{models.length} демонстрационных портфолио.</p>
        <Link className="editorial-link" href="/portfolios">Портфолио участников ↗</Link>
      </header>
      <Suspense fallback={<div className="catalog-loading" aria-busy="true" role="status">Загружаем каталог и фильтры…</div>}>
        <ModelCatalog />
      </Suspense>
    </main>
  );
}
