"use client";

import { useActionState, useState } from "react";
import type { AuthState } from "@/app/login/actions";
import { selectableAccountRoles } from "@/data/account-roles";

interface AccountFormProps {
  mode: "login" | "register";
  submit: (state: AuthState, fields: FormData) => Promise<AuthState>;
  returnTo?: string;
}

export function AccountForm({ mode, submit, returnTo }: AccountFormProps) {
  const [state, action, pending] = useActionState(submit, { error: "" });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roles, setRoles] = useState<string[]>([]);
  const registering = mode === "register";

  return (
    <form className="runway-auth-form" action={action} aria-labelledby="auth-title">
      {returnTo && <input name="returnTo" type="hidden" value={returnTo} />}
      {registering && (
        <label>
          Имя
          <input
            name="name"
            type="text"
            autoComplete="name"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            readOnly={pending}
            required
          />
        </label>
      )}

      <label>
        Электронная почта
        <input
          name="email"
          type="email"
          autoComplete={registering ? "email" : "username"}
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          readOnly={pending}
          required
        />
      </label>

      <label>
        Пароль
        <input
          name="password"
          type="password"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={registering ? 15 : undefined}
          maxLength={256}
          aria-describedby={registering ? "account-password-help" : undefined}
          readOnly={pending}
          required
        />
      </label>
      {registering && <p className="runway-auth-instruction" id="account-password-help">От 15 до 128 символов.</p>}

      {registering && (
        <fieldset className="runway-auth-roles" disabled={pending}>
          <legend>Дополнительные роли</legend>
          <p id="account-role-help">
            Каждый аккаунт получает роль зрителя. Роль ученика доступна сразу, профессиональные роли
            подтверждает администратор.
          </p>
          <div className="runway-auth-role-list" aria-describedby="account-role-help">
            {selectableAccountRoles.map((role) => (
              <label key={role.id}>
                <input
                  name="roles"
                  type="checkbox"
                  value={role.id}
                  checked={roles.includes(role.id)}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setRoles((previous) => checked
                      ? [...previous, role.id]
                      : previous.filter((id) => id !== role.id));
                  }}
                />
                {role.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {state.error && <p className="runway-auth-error" role="alert">{state.error}</p>}

      <button type="submit" disabled={pending}>
        {pending ? "Подождите…" : registering ? "Создать аккаунт" : "Войти"}
      </button>
    </form>
  );
}
