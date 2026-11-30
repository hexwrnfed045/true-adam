"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { applicationDirections } from "@/app/application-directions";
import "./menu-popup.css";

export function MenuPopup() {
  const [open, setOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const startedOnBackdrop = useRef(false);
  const permissionRequest = useRef<AbortController>(null);
  const dialogId = useId();

  async function loadAdminLink(signal: AbortSignal) {
    try {
      const response = await fetch("/api/session", { cache: "no-store", signal });
      if (!response.ok) return;
      const session: { isAdmin?: boolean } = await response.json();
      if (!signal.aborted) setIsAdmin(session.isAdmin === true);
    } catch {
      // The menu still works when the session request is cancelled or unavailable.
    }
  }

  function openMenu() {
    const menuDialog = dialog.current;
    if (!menuDialog || menuDialog.open) return;

    delete menuDialog.dataset.phase;
    menuDialog.showModal();
    // Commit the starting styles before starting the entrance transitions.
    menuDialog.getBoundingClientRect();
    menuDialog.dataset.phase = "visible";
    setOpen(true);
    setIsAdmin(false);
    permissionRequest.current = new AbortController();
    void loadAdminLink(permissionRequest.current.signal);
  }

  async function closeMenu() {
    const menuDialog = dialog.current;
    if (!menuDialog?.open || menuDialog.dataset.phase === "closing") return;

    permissionRequest.current?.abort();
    menuDialog.dataset.phase = "closing";
    const animations = menuDialog.getAnimations({ subtree: true });
    await Promise.allSettled(animations.map((animation) => animation.finished));
    menuDialog.close();
  }

  return (
    <div className="runway-popup">
      <button
        ref={trigger}
        type="button"
        className="runway-popup-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        onClick={openMenu}
      >
        Меню
        <span className="runway-popup-icon" aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        id={dialogId}
        className="runway-popup-dialog"
        aria-label="Меню"
        onPointerDown={(event) => {
          startedOnBackdrop.current = event.target === event.currentTarget;
        }}
        onPointerCancel={() => {
          startedOnBackdrop.current = false;
        }}
        onClick={(event) => {
          if (startedOnBackdrop.current && event.target === event.currentTarget) closeMenu();
          startedOnBackdrop.current = false;
        }}
        onCancel={(event) => {
          event.preventDefault();
          closeMenu();
        }}
        onClose={(event) => {
          if (event.currentTarget.open) return;
          startedOnBackdrop.current = false;
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        <nav className="runway-popup-nav" aria-label="Разделы сайта">
          {applicationDirections.filter(({ id }) => id !== "academy").map(({ id, label }) => (
            <Link key={id} href={`/${id}`} onClick={closeMenu}>
              {label}
            </Link>
          ))}
          <Link href="/feed" onClick={closeMenu}>Лента</Link>
          <Link href="/profile" onClick={closeMenu}>Профиль</Link>
          {isAdmin && <Link href="/admin" prefetch={false} onClick={closeMenu}>Админ-панель</Link>}
        </nav>
        <button type="button" className="runway-popup-close" onClick={closeMenu}>
          Закрыть меню
        </button>
      </dialog>
    </div>
  );
}
