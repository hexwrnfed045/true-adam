"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { eventReportDescriptionLimit, eventReportReasons } from "@/data/event-report.mjs";

const requestError = "Не удалось отправить жалобу. Попробуйте ещё раз.";

export function EventReportForm({ eventId, eventHref, loginHref }: {
  eventId: string;
  eventHref: string;
  loginHref: string;
}) {
  const descriptionId = useId();
  const descriptionField = useRef<HTMLTextAreaElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const [descriptionLength, setDescriptionLength] = useState(0);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<{ message: string; requiresLogin?: boolean } | null>(null);

  useEffect(() => {
    if (sent) confirmationHeading.current?.focus();
  }, [sent]);

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const fields = new FormData(event.currentTarget);
    const reason = fields.get("reason");
    const description = String(fields.get("description") ?? "").trim();
    if (!description) {
      setError({ message: "Опишите, что произошло." });
      descriptionField.current?.focus();
      return;
    }

    setError(null);
    setPending(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType: "event", targetId: eventId, reason, description }),
      });
      if (response.ok) {
        setSent(true);
        return;
      }

      const body: { error?: unknown } | null = await response.json().catch(() => null);
      setError({
        message: typeof body?.error === "string" ? body.error : requestError,
        requiresLogin: response.status === 401,
      });
    } catch {
      setError({ message: requestError });
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <section className="runway-event-report-confirmation">
        <h2 ref={confirmationHeading} tabIndex={-1}>Жалоба отправлена</h2>
        <p>Администратор рассмотрит ваше обращение.</p>
        <Link className="runway-event-report-primary" href={eventHref}>Вернуться к событию</Link>
      </section>
    );
  }

  return (
    <form className="runway-event-report-form" method="post" onSubmit={submitReport} aria-busy={pending}>
      <fieldset disabled={pending}>
        <legend>Причина жалобы</legend>
        <div className="runway-event-report-reasons">
          {eventReportReasons.map(({ value, label }) => (
            <label key={value}>
              <input type="radio" name="reason" value={value} required />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="runway-event-report-description">
        <label htmlFor={descriptionId}>Что произошло?</label>
        <p id={`${descriptionId}-help`}>Укажите детали, которые помогут проверить жалобу. До {eventReportDescriptionLimit} символов.</p>
        <textarea
          ref={descriptionField}
          id={descriptionId}
          name="description"
          rows={6}
          maxLength={eventReportDescriptionLimit}
          aria-describedby={`${descriptionId}-help ${descriptionId}-length`}
          onChange={(event) => setDescriptionLength(event.target.value.length)}
          readOnly={pending}
          required
        />
        <p id={`${descriptionId}-length`} className="runway-event-report-length">
          {descriptionLength} / {eventReportDescriptionLimit}
        </p>
      </div>

      {error && (
        <div className="runway-event-report-error" role="alert">
          <p>{error.message}</p>
          {error.requiresLogin && <Link href={loginHref}>Войти</Link>}
        </div>
      )}

      <div className="runway-event-report-actions">
        <button className="runway-event-report-primary" type="submit" disabled={pending}>
          {pending ? "Отправка…" : "Отправить жалобу"}
        </button>
        <Link href={eventHref}>Отмена</Link>
      </div>
    </form>
  );
}
