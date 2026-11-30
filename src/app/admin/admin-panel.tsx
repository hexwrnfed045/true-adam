"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionDialog } from "./admin-controls";
import type { AdminAction } from "./admin-data";
import { adminSections, type Section } from "./admin-navigation";
import { AdminAudit, AdminContent, AdminOverview, AdminReports, AdminUsers } from "./admin-sections";

export function AdminPanel({ section, accountId }: { section: Section; accountId: string }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="runway-page admin-page">
      <header className="admin-page-header">
        <h1>Админ-панель</h1>
      </header>
      <div className="admin-layout">
        <aside className="admin-sidebar" data-open={menuOpen}>
          <button type="button" className="admin-menu-toggle" aria-expanded={menuOpen} aria-controls="admin-navigation" onClick={() => setMenuOpen(!menuOpen)}>
            <span className="admin-menu-icon" aria-hidden="true" />
            Разделы
          </button>
          <nav id="admin-navigation" aria-label="Разделы админ-панели">
            {(Object.entries(adminSections) as [Section, string][]).map(([key, label]) => (
              <Link key={key} href={key === "overview" ? "/admin" : `/admin?section=${key}`} scroll={false}
                aria-current={section === key ? "page" : undefined} onClick={() => setMenuOpen(false)}>
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <AdminWorkspace key={section} section={section} accountId={accountId} />
      </div>
    </main>
  );
}

function AdminWorkspace({ section, accountId }: { section: Section; accountId: string }) {
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<AdminAction | null>(null);
  const [message, setMessage] = useState("");
  const reload = () => setRevision((current) => current + 1);
  const requestAction = (action: AdminAction) => {
    setMessage("");
    setAction(action);
  };
  const source = { revision, reload };

  return (
    <section className="admin-workspace" aria-labelledby="admin-section-title">
      <header className="admin-section-header">
        <h2 id="admin-section-title">{adminSections[section]}</h2>
        {section === "content" && <Link className="admin-button" href="/feed">Открыть ленту</Link>}
      </header>
      {message && <p className="admin-notice" role="status">{message}</p>}
      {section === "overview" && <AdminOverview {...source} />}
      {section === "users" && <AdminUsers {...source} currentAccountId={accountId} onAction={requestAction} />}
      {section === "reports" && <AdminReports {...source} currentAccountId={accountId} onAction={requestAction} />}
      {section === "content" && <AdminContent {...source} onAction={requestAction} />}
      {section === "audit" && <AdminAudit {...source} />}
      {action && (
        <ActionDialog action={action} onClose={() => setAction(null)} onSuccess={(message) => {
          setAction(null);
          setMessage(message);
          reload();
        }} />
      )}
    </section>
  );
}
