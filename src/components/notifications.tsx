"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Button, Skeleton } from "@mui/material";
import { EVENT_TIME_ZONE } from "@/data/events";
import { api, jsonRequest } from "@/lib/client-api";
import { APPLICATION_STATUS_LABELS } from "@/lib/validation";
import type { AccountNotification, NotificationCount, NotificationPage } from "@/types/notifications";
import { useSession } from "./session-provider";
import "./notifications.css";

const endpoint = "/api/notifications";
const notificationSignal = "runway-notifications-change";
const pageHref = "/account/notifications";

export function NotificationLink({ className = "" }: { className?: string }) {
  const { user, loading } = useSession();
  const userId = user?.id;
  const [count, setCount] = useState<NotificationCount | null>(null);

  useEffect(() => {
    if (!userId || loading) return;
    const controller = new AbortController();
    let generation = 0;
    async function refreshCount() {
      if (document.visibilityState === "hidden") return;
      const current = ++generation;
      try {
        const result = await api<NotificationCount>(`${endpoint}?count=1`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]),
        });
        if (!controller.signal.aborted && result.userId === userId && current === generation) setCount(result);
      } catch {
        // The notification page can display and retry loading errors.
      }
    }
    void refreshCount();
    const timer = window.setInterval(() => void refreshCount(), 60_000);
    window.addEventListener(notificationSignal, refreshCount);
    document.addEventListener("visibilitychange", refreshCount);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener(notificationSignal, refreshCount);
      document.removeEventListener("visibilitychange", refreshCount);
    };
  }, [userId, loading]);

  if (!userId || loading) return null;
  const unread = count?.userId === userId ? count.unreadCount : 0;
  return <Link href={pageHref} className={`notification-link ${className}`}
    aria-label={unread ? `Уведомления. Непрочитанных: ${unread}` : undefined}>
    Уведомления
    {unread > 0 && <span className="notification-badge" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>}
  </Link>;
}

const headings: Record<AccountNotification["kind"], string> = {
  application_received: "Новая заявка на ваше мероприятие",
  application_status: "Обновился статус заявки",
  event_updated: "Мероприятие обновлено",
  event_canceled: "Мероприятие отменено",
  event_archived: "Мероприятие снято с публикации",
};

const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium", timeStyle: "short", timeZone: EVENT_TIME_ZONE,
});

function notificationDestination(item: AccountNotification) {
  if (item.kind === "application_received" || item.organizerOnly) {
    return { href: "/account/organizer", label: "К заявкам организатора" };
  }
  if ((item.kind === "event_updated" || item.kind === "event_canceled") && item.eventId) {
    return { href: `/events/${encodeURIComponent(item.eventId)}`, label: "Открыть мероприятие" };
  }
  return { href: "/account", label: "К моим заявкам" };
}

function checkIdentity<T extends NotificationCount>(data: T, userId: string) {
  if (data.userId !== userId) throw new Error("Аккаунт изменился. Обновите страницу.");
  return data;
}

function NotificationList({ userId }: { userId: string }) {
  const [page, setPage] = useState<NotificationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<NotificationPage>(endpoint, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    }).then(data => {
      if (!controller.signal.aborted) setPage(checkIdentity(data, userId));
    }).catch(problem => {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Не удалось загрузить уведомления.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [userId, version]);

  function refresh() {
    setError("");
    setLoading(true);
    setVersion(previous => previous + 1);
  }

  async function markRead(id: number | "all") {
    setBusy(true);
    setError("");
    try {
      const result = checkIdentity(await jsonRequest<NotificationCount>(endpoint, "PATCH", { id, expectedUserId: userId }), userId);
      const now = new Date().toISOString();
      setPage(previous => previous && {
        ...previous,
        unreadCount: result.unreadCount,
        notifications: previous.notifications.map(item => (id === "all" || item.id === id) && !item.readAt
          ? { ...item, readAt: now } : item),
      });
      window.dispatchEvent(new Event(notificationSignal));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Не удалось отметить уведомление.");
    } finally {
      setBusy(false);
    }
  }

  async function loadOlder() {
    if (!page?.nextBefore) return;
    setBusy(true);
    setError("");
    try {
      const result = checkIdentity(await api<NotificationPage>(`${endpoint}?before=${page.nextBefore}`), userId);
      setPage(previous => previous && { ...result, notifications: [...previous.notifications, ...result.notifications] });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Не удалось загрузить предыдущие уведомления.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <div className="notification-toolbar">
      <p role="status">{loading ? "Загружаем уведомления…" : page ? `Непрочитанных: ${page.unreadCount}` : null}</p>
      <div>
        <Button onClick={refresh} disabled={loading || busy}>Обновить</Button>
        <Button variant="outlined" onClick={() => void markRead("all")} disabled={loading || busy || !page?.unreadCount}>Прочитать все</Button>
      </div>
    </div>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {loading && !page && <div aria-busy="true"><Skeleton height={80} /><Skeleton height={80} /></div>}
    {page?.notifications.length ? <ul className="notification-list">
      {page.notifications.map(item => {
        const { href, label } = notificationDestination(item);
        return <li className="notification-item" key={item.id}>
          <div>
            <p className="notification-meta">
              {!item.readAt && <span className="notification-unread">Новое</span>}
              <time dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
            </p>
            <h2>{headings[item.kind]}</h2>
            <p>{item.subject}{item.status && ` · ${APPLICATION_STATUS_LABELS[item.status]}`}</p>
          </div>
          <div className="notification-item-actions">
            <Link className="text-link" href={href}>{label} ↗</Link>
            {!item.readAt && <Button size="small" disabled={loading || busy} onClick={() => void markRead(item.id)}>Прочитано</Button>}
          </div>
        </li>;
      })}
    </ul> : page && <div className="empty-state"><h2>Уведомлений пока нет</h2><p>Здесь будут появляться новости по вашим заявкам и мероприятиям.</p></div>}
    {page?.nextBefore && <Button sx={{ my: 2 }} variant="outlined" disabled={loading || busy} onClick={() => void loadOlder()}>Показать предыдущие</Button>}
  </>;
}

export function Notifications() {
  const { user, loading } = useSession();
  return <main id="main-content" className="page-shell account-section notification-page">
    <Link className="text-link" href="/account">← В личный кабинет</Link>
    <header className="page-heading"><h1>Уведомления</h1></header>
    {loading ? <Skeleton height={180} /> : user ? <NotificationList key={user.id} userId={user.id} /> : (
      <div className="empty-state">
        <h2>Войдите, чтобы открыть уведомления</h2>
        <Link className="button button-dark" href={`/login?next=${encodeURIComponent(pageHref)}`}>Войти ↗</Link>
      </div>
    )}
  </main>;
}
