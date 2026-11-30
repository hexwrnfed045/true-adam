"use client";

import { useActionState, useId, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { removeProfilePhoto } from "./media-actions";
import "./media-form.css";

const fileLimit = 8 * 1024 * 1024;
const uploadFailure = "Не удалось загрузить фотографию. Попробуйте ещё раз.";

export function ProfilePhotoUploader({ kind }: { kind: "avatar" | "photo" }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const photo = input.files?.[0];
    input.value = "";
    if (!photo || pending) return;
    if (photo.size === 0) {
      setMessage("Файл пуст. Выберите другую фотографию.");
      return;
    }
    if (photo.size > fileLimit) {
      setMessage("Выберите фотографию размером до 8 МБ.");
      return;
    }

    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/profile/media/${kind}`, { method: "PUT", body: photo });
      if (!response.ok) {
        const result = (await response.json().catch(() => null)) as { message?: string } | null;
        setMessage(result?.message || uploadFailure);
        return;
      }
      setMessage(kind === "avatar" ? "Аватар сохранён." : "Фотография добавлена.");
      router.refresh();
    } catch {
      setMessage(uploadFailure);
    } finally {
      setPending(false);
    }
  }

  const label = kind === "avatar" ? "Файл аватара" : "Файл для портфолио";
  const actionLabel = kind === "avatar" ? "Изменить аватар" : "Добавить фото";

  return (
    <div className="runway-media-form">
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        aria-label={label}
        aria-describedby={hintId}
        onChange={upload}
        hidden
        disabled={pending}
      />
      <button
        className="runway-media-upload"
        type="button"
        aria-describedby={hintId}
        disabled={pending}
        onClick={() => fileInput.current?.click()}
      >
        {pending ? "Загрузка…" : actionLabel}
      </button>
      <p id={hintId}>JPEG, PNG или WebP до 8 МБ.</p>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

export function ProfilePhotoDelete({ id, label = "Удалить фото" }: { id: string; label?: string }) {
  const [message, action, pending] = useActionState(removeProfilePhoto, "");
  const [confirming, setConfirming] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);

  return (
    <form className="runway-media-delete" action={action}>
      <input name="id" type="hidden" value={id} />
      <button
        ref={deleteButton}
        type={confirming ? "submit" : "button"}
        disabled={pending}
        onClick={confirming ? undefined : (event) => {
          event.preventDefault();
          setConfirming(true);
        }}
      >
        {pending ? "Удаление…" : confirming ? "Подтвердить удаление" : label}
      </button>
      {confirming && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setConfirming(false);
            deleteButton.current?.focus();
          }}
        >
          Отмена
        </button>
      )}
      {confirming && !pending && message && <p role="status">{message}</p>}
    </form>
  );
}
