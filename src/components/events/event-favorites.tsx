"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Button, Skeleton } from "@mui/material";
import { formatEventDate } from "@/data/events";
import { api, jsonRequest } from "@/lib/client-api";
import type { EventFavoritesResponse, SavedEvent } from "@/types/event-favorites";
import { useSession } from "../session-provider";

const route = "/api/favorites/events";

function useEventFavorites(userId: string) {
  const [favorites, setFavorites] = useState<SavedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<EventFavoritesResponse>(route, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
    }).then(data => {
      if (data.userId !== userId) throw new Error("Аккаунт изменился. Обновите страницу.");
      if (!controller.signal.aborted) setFavorites(data.favorites);
    }).catch(problem => {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : "Не удалось загрузить избранное.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [userId, attempt]);

  async function save(id: string, saved: boolean) {
    setPending(true);
    setError("");
    try {
      const data = await jsonRequest<EventFavoritesResponse>(route, "PUT", { id, saved, expectedUserId: userId });
      if (data.userId !== userId) throw new Error("Аккаунт изменился. Обновите страницу.");
      setFavorites(data.favorites);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Не удалось обновить избранное.");
    } finally {
      setPending(false);
    }
  }

  function retry() {
    setLoading(true);
    setError("");
    setAttempt(value => value + 1);
  }
  return { favorites, loading, pending, error, save, retry };
}

function MemberFavoriteButton({ userId, id }: { userId: string; id: string }) {
  const { favorites, loading, pending, error, save, retry } = useEventFavorites(userId);
  const saved = favorites.some(item => item.id === id);
  return <div>
    <Button variant="outlined" aria-pressed={saved} disabled={loading || pending}
      onClick={() => void save(id, !saved)}>
      {saved ? "В избранном" : "В избранное"}
    </Button>
    {error && <Alert severity="error" sx={{ mt: 1 }} action={<Button onClick={retry}>Повторить</Button>}>{error}</Alert>}
  </div>;
}

export function EventFavoriteButton({ id }: { id: string }) {
  const { user, loading } = useSession();
  if (loading) return <Button variant="outlined" disabled>В избранное</Button>;
  if (!user) {
    const next = encodeURIComponent(`/events/${id}/`);
    return <Button component={Link} href={`/login?next=${next}`} variant="outlined">В избранное</Button>;
  }
  return <MemberFavoriteButton key={user.id} userId={user.id} id={id} />;
}

export function SavedEvents({ userId }: { userId: string }) {
  const { favorites, loading, pending, error, save, retry } = useEventFavorites(userId);
  return <section aria-labelledby="saved-events-heading" className="mb-4">
    <h2 id="saved-events-heading">Сохранённые события</h2>
    {error && <Alert severity="error" action={<Button onClick={retry}>Повторить</Button>}>{error}</Alert>}
    {loading ? <Skeleton height={72} /> : favorites.length > 0 ? (
      <ul className="list-unstyled">
        {favorites.map(({ id, event }) => <li key={id} className="account-record">
          <div>
            <h3>{event ? <Link href={`/events/${id}/`}>{event.title} ↗</Link> : "Событие недоступно"}</h3>
            {event && <p><time dateTime={event.date}>{formatEventDate(event.date)}</time> · {event.city}</p>}
          </div>
          <Button size="small" onClick={() => void save(id, false)} disabled={pending}
            aria-label={event ? `Убрать из избранного: ${event.title}` : "Убрать недоступное событие"}>Убрать</Button>
        </li>)}
      </ul>
    ) : !error && <p className="muted">Можно сохранить событие на <Link href="/events">странице программы</Link>.</p>}
  </section>;
}
