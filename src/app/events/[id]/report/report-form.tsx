"use client";

import { Alert } from "@mui/material";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { eventReportDescriptionLimit, eventReportReasons } from "@/data/community-report-reasons";
import { ApiError, jsonRequest } from "@/lib/client-api";

export function EventReportForm({ eventId, eventHref, loginHref }: {
  eventId: string;
  eventHref: string;
  loginHref: string;
}) {
  const descriptionId = useId();
  const sending = useRef(false);
  const descriptionField = useRef<HTMLTextAreaElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  const [descriptionLength, setDescriptionLength] = useState(0);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<{ message: string; requiresLogin?: boolean } | null>(null);

  useEffect(() => {
    if (sent) confirmationHeading.current?.focus();
  }, [sent]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const fields = new FormData(event.currentTarget);
    const reason = String(fields.get("reason") ?? "");
    const description = String(fields.get("description") ?? "").trim();
    if (!description) {
      setError({ message: "Опишите, что произошло." });
      descriptionField.current?.focus();
      return;
    }

    sending.current = true;
    setPending(true);
    setError(null);
    try {
      await jsonRequest("/api/reports", "POST", { targetType: "event", targetId: eventId, reason, description });
      setSent(true);
    } catch (problem) {
      setError({
        message: problem instanceof Error ? problem.message : "Не удалось отправить жалобу. Попробуйте ещё раз.",
        requiresLogin: problem instanceof ApiError && problem.status === 401,
      });
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  if (sent) {
    return (
      <section className="event-report-confirmation">
        <h2 ref={confirmationHeading} tabIndex={-1}>Жалоба отправлена</h2>
        <p>Администратор рассмотрит ваше обращение.</p>
        <Link className="button button-dark" href={eventHref}>Вернуться к событию</Link>
      </section>
    );
  }

  return (
    <form className="event-report-form" method="post" onSubmit={submit} aria-busy={pending}>
      <fieldset disabled={pending}>
        <legend>Причина жалобы</legend>
        <div className="event-report-reasons">
          {eventReportReasons.map(({ value, label }) => (
            <label key={value}>
              <input type="radio" name="reason" value={value} required />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="event-report-description">
        <label htmlFor={descriptionId}>Что произошло?</label>
        <p id={`${descriptionId}-help`}>Укажите детали, которые помогут проверить жалобу. До {eventReportDescriptionLimit} символов.</p>
        <textarea
          ref={descriptionField}
          id={descriptionId}
          name="description"
          rows={6}
          maxLength={eventReportDescriptionLimit}
          aria-describedby={`${descriptionId}-help ${descriptionId}-length`}
          onChange={event => setDescriptionLength(event.target.value.length)}
          readOnly={pending}
          required
        />
        <p id={`${descriptionId}-length`} className="event-report-length">{descriptionLength} / {eventReportDescriptionLimit}</p>
      </div>
      {error && (
        <Alert severity="error">
          {error.message}
          {error.requiresLogin && <> <Link className="event-report-login" href={loginHref}>Войти</Link></>}
        </Alert>
      )}
      <div className="event-report-actions">
        <button className="button button-dark" type="submit" disabled={pending}>
          {pending ? "Отправка…" : "Отправить жалобу"}
        </button>
        <Link href={eventHref}>Отмена</Link>
      </div>
    </form>
  );
}
