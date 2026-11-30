"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { InquiryState } from "./submit-inquiry";

type InquiryFormProps = {
  profile: { name: string; email: string };
  submitAction: (state: InquiryState, formData: FormData) => Promise<InquiryState>;
};

export function InquiryForm({ profile, submitAction }: InquiryFormProps) {
  const [state, formAction, pending] = useActionState(submitAction, { status: "idle" });
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [message, setMessage] = useState("");

  return (
    <div className="runway-apply-form">
      <h3 id="model-contact-form-title">Предложить сотрудничество</h3>

      {state.status !== "saved" && (
        <form action={formAction} aria-labelledby="model-contact-form-title model-contact-name">
          <label>
            Имя
            <input
              type="text" name="name" autoComplete="name" maxLength={100}
              value={name} onChange={(event) => setName(event.target.value)}
              readOnly={pending} required
            />
          </label>
          <label>
            Электронная почта для ответа
            <input
              type="email" name="email" autoComplete="email" maxLength={254}
              value={email} onChange={(event) => setEmail(event.target.value)}
              readOnly={pending} required
            />
          </label>
          <label>
            Описание проекта
            <textarea
              name="message" rows={5} maxLength={2000}
              value={message} onChange={(event) => setMessage(event.target.value)}
              aria-describedby="model-contact-project-hint" readOnly={pending} required
            />
          </label>
          <p id="model-contact-project-hint">Укажите бренд или команду, город, дату и условия сотрудничества.</p>
          <button type="submit" disabled={pending}>
            {pending ? "Отправляем…" : "Отправить запрос"}
          </button>
        </form>
      )}

      <div className="runway-apply-status" role="status">
        {state.status === "error" && <p>{state.message}</p>}
        {state.status === "saved" && (
          <>
            <p><strong>Запрос сохранён.</strong> Команда Runway Models сможет ответить на указанную почту.</p>
            <p>Номер обращения <span className="runway-apply-receipt">{state.id}</span></p>
            <Link className="runway-apply-request-link" href={`/profile/requests/${encodeURIComponent(state.id)}`}>
              Открыть запрос
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
