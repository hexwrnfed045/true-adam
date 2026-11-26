import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getAccountRequestForEdit, listAdditionalRequestPhotos } from "@/server/application-store.mjs";
import { getCurrentAccount } from "@/server/session";
import { getPortfolioDefaults } from "@/server/portfolio-defaults";
import { saveRequestEdit } from "./actions";
import { EditRequestForm } from "./edit-form";
import "./edit.css";

export const metadata: Metadata = { title: "Изменить заявку | Runway Models" };

export default async function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const account = await getCurrentAccount();
  if (!account) redirect("/login");
  const { id } = await params;
  const request = getAccountRequestForEdit(account.id, id);
  if (!request) notFound();

  const photos = request.kind === "model-inquiry" ? [] : listAdditionalRequestPhotos(account.id, id);
  const defaults = request.kind !== "model-inquiry" && !request.portfolio ? getPortfolioDefaults(account, photos) : undefined;
  return (
    <main className="runway-page">
      <div className="request-edit-page">
        <Link className="request-edit-back" href="/profile?tab=requests">← Мои заявки</Link>
        <header>
          <h1 id="request-edit-title">Изменить заявку</h1>
          <p>{request.title}</p>
        </header>
        <EditRequestForm
          key={request.id}
          request={request}
          gallery={photos}
          defaults={defaults}
          submit={saveRequestEdit.bind(null, request.id)}
        />
      </div>
    </main>
  );
}
