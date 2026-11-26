"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { ModelPhoto } from "@/data/models";
import { PhotoCredit } from "./photo-credit";

export function ModelGallery({ name, photos }: { name: string; photos: readonly [ModelPhoto, ...ModelPhoto[]] }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const photo = photos[index];

  function openPhoto(next: number, button: HTMLButtonElement) {
    setIndex(next);
    opener.current = button;
    dialog.current?.showModal();
  }

  function step(offset: number) {
    setIndex((current) => (current + offset + photos.length) % photos.length);
  }

  return (
    <>
      <div className="runway-portfolio-photos">
        {photos.map((item, position) => (
          <figure key={item.image.src}>
            <button
              type="button"
              className="runway-portfolio-photo"
              aria-label={`Увеличить фото ${position + 1}`}
              onClick={(event) => openPhoto(position, event.currentTarget)}
            >
              <Image
                src={item.image}
                alt={`${name} · ${item.shoot ?? `фото ${position + 1}`}`}
                fill
                sizes={position === 0 ? "(min-width: 46rem) 40vw, 92vw" : "(min-width: 46rem) 22vw, 45vw"}
                style={item.position ? { objectPosition: item.position } : undefined}
              />
              <span aria-hidden="true">＋</span>
            </button>
            <figcaption className="runway-portfolio-credit"><PhotoCredit photo={item} /></figcaption>
          </figure>
        ))}
      </div>

      <dialog
        ref={dialog}
        className="runway-photo-viewer"
        aria-label={`Фотографии ${name}`}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onClose={() => opener.current?.focus({ preventScroll: true })}
        onKeyDown={(event) => {
          if (photos.length > 1 && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault();
            step(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div className="runway-photo-viewer-body">
          <div className="runway-photo-viewer-toolbar">
            <span role="status">{index + 1} / {photos.length}</span>
            <button type="button" aria-label="Закрыть галерею" onClick={() => dialog.current?.close()}>×</button>
          </div>
          <Image src={photo.image} alt={`${name} · ${photo.shoot ?? `фото ${index + 1}`}`} sizes="90vw" />
          <div className="runway-photo-viewer-toolbar">
            <p className="runway-portfolio-credit"><PhotoCredit photo={photo} /></p>
            {photos.length > 1 && (
              <div className="runway-photo-viewer-nav">
                <button type="button" aria-label="Предыдущее фото" onClick={() => step(-1)}>←</button>
                <button type="button" aria-label="Следующее фото" onClick={() => step(1)}>→</button>
              </div>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
