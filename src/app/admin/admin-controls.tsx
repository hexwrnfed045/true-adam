import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { adminRequest, type AdminAction, type PageResult } from "./admin-data";

const adminDate = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Qyzylorda",
});

export function AdminDate({ timestamp }: { timestamp: number }) {
  return <time dateTime={new Date(timestamp).toISOString()}>{adminDate.format(timestamp)}</time>;
}

export function Badge({ tone, children }: { tone: "green" | "red" | "amber" | "neutral"; children: ReactNode }) {
  return <span className={`admin-badge admin-badge-${tone}`}>{children}</span>;
}

export function AdminTable({ headers, label, children }: { headers: string[]; label: string; children: ReactNode }) {
  return (
    <div className="admin-table-shell">
      <table className="admin-table" aria-label={label} role="table">
        <thead role="rowgroup"><tr role="row">{headers.map((header) => <th key={header} scope="col" role="columnheader">{header}</th>)}</tr></thead>
        <tbody role="rowgroup">{children}</tbody>
      </table>
    </div>
  );
}

export function Cell({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <td role="cell" className={className}>
      <span className="admin-mobile-label" aria-hidden="true">{label}</span>
      <div className="admin-cell-value">{children}</div>
    </td>
  );
}

export function Pagination({ data, onPage }: { data: PageResult<unknown>; onPage: (page: number) => void }) {
  if (data.totalPages < 2 && data.page <= 1) return null;
  const lastPage = Math.max(data.totalPages, 1);
  return (
    <nav className="admin-pagination" aria-label="Страницы результатов">
      <span>Страница {Math.min(data.page, lastPage)} из {lastPage}</span>
      <div className="admin-actions">
        <button className="admin-button" type="button" onClick={() => onPage(data.page - 1)} disabled={data.page <= 1}>Назад</button>
        <button className="admin-button" type="button" onClick={() => onPage(data.page + 1)} disabled={data.page >= lastPage}>Далее</button>
      </div>
    </nav>
  );
}

export function RequestState({ error, onRetry }: { error?: string; onRetry: () => void }) {
  if (!error) return <p className="admin-empty" role="status">Загрузка…</p>;
  return (
    <div className="admin-empty">
      <p role="alert">{error}</p>
      <button className="admin-button" type="button" onClick={onRetry}>Повторить</button>
    </div>
  );
}

export function ActionDialog({ action, onClose, onSuccess }: {
  action: AdminAction;
  onClose: () => void;
  onSuccess: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    const returnFocus = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus();
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (action.requiresReason && !reason) {
      setError("Укажите причину блокировки.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const options: RequestInit = { method: action.method ?? "PATCH" };
      if (action.action) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify({ action: action.action, ...(action.requiresReason ? { reason } : {}) });
      }
      await adminRequest(action.path, options);
      onSuccess(action.success);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось выполнить действие.");
      setBusy(false);
    }
  }

  return (
    <dialog className="admin-dialog" ref={dialogRef} aria-labelledby="admin-dialog-title" aria-describedby="admin-dialog-description" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <form onSubmit={submit}>
        <h2 id="admin-dialog-title">{action.label}?</h2>
        <p id="admin-dialog-description">{action.description}</p>
        {action.requiresReason && (
          <label className="admin-field">
            <span>Причина блокировки</span>
            <textarea name="reason" required maxLength={500} rows={3} disabled={busy} />
          </label>
        )}
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-dialog-actions">
          <button className="admin-button" type="button" disabled={busy} onClick={onClose}>Отмена</button>
          <button className={`admin-button ${action.danger ? "admin-button-danger" : "admin-button-primary"}`} type="submit" disabled={busy}>
            {busy ? "Выполняется…" : action.label}
          </button>
        </div>
      </form>
    </dialog>
  );
}
