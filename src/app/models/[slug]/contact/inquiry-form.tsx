"use client";

import { useActionState, useState } from "react";
import type { InquiryState } from "./submit-inquiry";

type InquiryFormProps = {
  submitAction: (state: InquiryState, formData: FormData) => Promise<InquiryState>;
};

export function InquiryForm({ submitAction }: InquiryFormProps) {
  const [state, formAction, pending] = useActionState(submitAction, { status: "idle" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  return (
    <div className="runway-apply-form">
      <h3 id="model-contact-form-title">Сообщение о сотрудничестве</h3>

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
            Сообщение
            <textarea
              name="message" rows={5} maxLength={2000}
              value={message} onChange={(event) => setMessage(event.target.value)}
              readOnly={pending} required
            />
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Отправляем…" : "Отправить сообщение"}
          </button>
        </form>
      )}

      <div className="runway-apply-status" role="status">
        {state.status === "error" && <p>{state.message}</p>}
        {state.status === "saved" && (
          <>
            <p><strong>Сообщение принято.</strong> Команда Runway Models сможет ответить на указанную почту.</p>
            <p>Номер обращения <span className="runway-apply-receipt">{state.id}</span></p>
          </>
        )}
      </div>
    </div>
  );
}
