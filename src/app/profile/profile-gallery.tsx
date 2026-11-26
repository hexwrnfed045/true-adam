"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ProfilePhotoDelete } from "./media-form";

type GalleryPhoto = { id: string; src: string; width: number; height: number };

export function ProfileGallery({ photos }: { photos: GalleryPhoto[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const index = Math.max(0, photos.findIndex(photo => photo.id === selectedId));
  const current = photos[index];
  function move(offset: number) {
    setSelectedId(photos[(index + offset + photos.length) % photos.length].id);
  }
  return (
    <>
      <div className="account-grid">
        {photos.map((photo, i) => (
          <button className="account-photo" key={photo.id} type="button" aria-label={`Открыть фото ${i + 1}`}
            onClick={() => { setSelectedId(photo.id); dialog.current?.showModal(); }}>
            <Image src={photo.src} alt="" fill sizes="(min-width: 62rem) 19rem, 31vw" unoptimized />
          </button>
        ))}
      </div>
      <dialog className="account-photo-dialog" ref={dialog} aria-label="Просмотр портфолио"
        onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}
        onKeyDown={e => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); move(e.key === "ArrowLeft" ? -1 : 1); }
        }}>
        <div className="account-lightbox">
          <div className="account-lightbox-bar">
            <span role="status">{index + 1} / {photos.length}</span>
            <button type="button" onClick={() => dialog.current?.close()}>Закрыть</button>
          </div>
          <Image key={current.id} src={current.src} alt={`Фото из портфолио, ${index + 1}`} width={current.width} height={current.height} unoptimized />
          <div className="account-lightbox-bar">
            <ProfilePhotoDelete key={current.id} id={current.id} />
            {photos.length > 1 && <div className="account-photo-nav">
              <button type="button" aria-label="Предыдущее фото" onClick={() => move(-1)}>←</button>
              <button type="button" aria-label="Следующее фото" onClick={() => move(1)}>→</button>
            </div>}
          </div>
        </div>
      </dialog>
    </>
  );
}
