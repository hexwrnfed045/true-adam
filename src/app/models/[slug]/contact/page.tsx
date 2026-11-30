import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RequestAccessNotice } from "@/app/apply/request-access-notice";
import { models } from "@/data/models";
import { getRequestAccess } from "@/data/request-access";
import { getCurrentAccount } from "@/server/session";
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

  const account = await getCurrentAccount();
  const access = getRequestAccess(account, "model-inquiry");
  const returnTo = `/models/${model.slug}/contact`;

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

          {access === "allowed" && account ? (
            <InquiryForm
              key={`${model.slug}:${account.id}`}
              profile={{ name: account.name, email: account.email }}
              submitAction={submitInquiry.bind(null, model.slug, randomUUID())}
            />
          ) : access !== "allowed" && (
            <RequestAccessNotice access={access} requiredRole="model-inquiry" returnTo={returnTo} />
          )}
        </section>
      </div>
    </main>
  );
}
