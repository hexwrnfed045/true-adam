"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { editProfile } from "./actions";

export function EditProfileForm({ initialName, initialBio }: { initialName: string; initialBio: string }) {
  const [name, setName] = useState(initialName);
  const [bio, setBio] = useState(initialBio);
  const [error, action, pending] = useActionState(editProfile, "");
  return (
    <form className="account-edit-form" action={action}>
      <label>Имя<input name="name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" required maxLength={100} /></label>
      <label>О себе<textarea name="bio" rows={4} value={bio} onChange={e => setBio(e.target.value)} maxLength={1200} /></label>
      {error && <p role="alert">{error}</p>}
      <div className="account-actions">
        <button className="account-button account-primary" type="submit" disabled={pending}>{pending ? "Сохраняем…" : "Сохранить"}</button>
        <Link className="account-button" href="/profile">Отмена</Link>
      </div>
    </form>
  );
}
