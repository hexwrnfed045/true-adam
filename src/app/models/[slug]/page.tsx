import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModelGallery } from "@/components/model-gallery";
import { models } from "@/data/models";
import { modelMeasurements } from "@/data/model-measurements";
import { agencyGalleries, extraModelPhotos } from "@/data/model-photos";
import "./portfolio.css";

type PortfolioPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PortfolioPageProps): Promise<Metadata> {
  const { slug } = await params;
  const model = models.find((entry) => entry.slug === slug);
  return { title: model ? `${model.name} | Runway Models` : "Портфолио | Runway Models" };
}

const numberFormat = new Intl.NumberFormat("ru-RU");

export default async function PortfolioPage({ params }: PortfolioPageProps) {
  const { slug } = await params;
  const model = models.find((entry) => entry.slug === slug);
  if (!model) notFound();

  const specs = modelMeasurements[model.slug];
  const fields = [
    { label: "Рост", value: specs.height, unit: "см" },
    { label: "Вес", value: specs.weight, unit: "кг" },
    { label: "Грудь", value: specs.chest, unit: "см" },
    { label: "Талия", value: specs.waist, unit: "см" },
    { label: "Бёдра", value: specs.hips, unit: "см" },
    { label: "Обувь", value: specs.shoe, unit: "EU" },
    { label: "Одежда", value: specs.clothing },
    { label: "Цвет глаз", value: specs.eyes },
    { label: "Цвет волос", value: specs.hair },
  ];
  const photos = [model.photo, ...extraModelPhotos[model.slug]] as const;
  const agencyGallery = agencyGalleries[slug];

  return (
    <main className="runway-page runway-portfolio">
      <Link href="/" className="runway-portfolio-back">← К моделям</Link>
      <header className="runway-portfolio-heading">
        <h1 lang="en">{model.name}</h1>
        <Link href={`/models/${model.slug}/contact`} className="runway-portfolio-contact">Связаться ↗</Link>
      </header>

      <div className="runway-portfolio-layout">
        <section aria-label="Фотографии">
          <ModelGallery name={model.name} photos={photos} />
          {agencyGallery && (
            <a href={agencyGallery.href} className="runway-portfolio-more">
              Больше фото в портфолио {agencyGallery.name} ↗
            </a>
          )}
        </section>

        <section className="runway-portfolio-specs" aria-labelledby="portfolio-specs-title">
          <h2 id="portfolio-specs-title">Параметры</h2>
          <dl>
            {fields.map(({ label, value, unit }) => {
              const isExample = typeof value === "object";
              const display = isExample ? value.example : value;
              return (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    {typeof display === "number" ? numberFormat.format(display) : display}
                    {unit && ` ${unit}`}
                    {isExample && <><sup aria-hidden="true"> *</sup><span className="sr-only"> (вымышленное значение)</span></>}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p>* Вымышленные значения для примера.</p>
          <p>Остальные параметры по данным <a href={specs.source}>{specs.agency} ↗</a></p>
        </section>
      </div>
    </main>
  );
}
