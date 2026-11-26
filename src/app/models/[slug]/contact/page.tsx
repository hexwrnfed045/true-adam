import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { models } from "@/data/models";
import { InquiryForm } from "./inquiry-form";
import { submitInquiry } from "./submit-inquiry";
import "../../../apply/apply.css";

export const metadata: Metadata = {
  title: "Запрос по модели | Runway Models",
  description: "Отправьте команде Runway Models запрос по выбранной модели.",
};

export default async function ModelContactPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const model = models.find((entry) => entry.slug === slug);

  if (!model) notFound();

  const action = submitInquiry.bind(null, model.slug, randomUUID());

  return (
    <main className="runway-page">
      <div className="runway-apply-content">
        <p className="runway-apply-back"><Link href={`/models/${model.slug}`}>← К портфолио</Link></p>
        <h1 className="runway-apply-title">Запрос по модели</h1>

        <section className="runway-apply-details" aria-labelledby="model-contact-name">
          <div className="runway-apply-destination">
            <h2 id="model-contact-name">{model.name}</h2>
            <p className="mt-4">Предложения о сотрудничестве получает команда Runway Models.</p>
          </div>

          <InquiryForm key={model.slug} submitAction={action} />
        </section>
      </div>
    </main>
  );
}
