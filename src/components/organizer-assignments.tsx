'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, MenuItem, Skeleton, TextField } from '@mui/material';
import { formatEventDate } from '@/data/events';
import { api, ApiError, jsonRequest } from '@/lib/client-api';

type EventAssignment = { id: string; title: string; date: string; organizerId: string | null };
type Organizer = { id: string; name: string; email: string };
type AssignmentData = { events: EventAssignment[]; organizers: Organizer[] };
const endpoint = '/api/admin/organizers';

export function OrganizerAssignments() {
  const [data, setData] = useState<AssignmentData | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [eventId, setEventId] = useState('');
  const [organizerId, setOrganizerId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const event = data?.events.find(item => item.id === eventId);

  useEffect(() => {
    const controller = new AbortController();
    api<AssignmentData>(endpoint, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(problem => {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Не удалось загрузить назначения.');
      });
    return () => controller.abort();
  }, [attempt]);

  function selectEvent(id: string) {
    setEventId(id);
    setOrganizerId(data?.events.find(item => item.id === id)?.organizerId ?? '');
    setError('');
    setNotice('');
  }

  async function save(form: FormEvent<HTMLFormElement>) {
    form.preventDefault();
    if (!event || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await jsonRequest<AssignmentData>(endpoint, 'PUT', {
        eventId: event.id,
        organizerId: organizerId || null,
        expectedOrganizerId: event.organizerId,
      });
      setData(updated);
      setNotice(organizerId ? 'Организатор назначен.' : 'Назначение снято.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Не удалось сохранить назначение.');
      if (problem instanceof ApiError && problem.status === 409) {
        setEventId('');
        setOrganizerId('');
        setAttempt(value => value + 1);
      }
    } finally {
      setBusy(false);
    }
  }

  const reload = () => {
    setError('');
    setAttempt(value => value + 1);
  };

  return <section aria-labelledby="organizer-assignments-heading">
    <div className="community-admin-heading">
      <div>
        <h2 id="organizer-assignments-heading">Организаторы мероприятий</h2>
        <p>Назначенный организатор сможет просматривать заявки и сохранять решения по своему событию.</p>
      </div>
    </div>
    {error && <Alert severity="error" action={!data && <Button onClick={reload}>Повторить</Button>}>{error}</Alert>}
    {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}
    {!data ? !error && <Skeleton height={112} /> : data.events.length === 0 ? <p>Сначала опубликуйте мероприятие в разделе «Программа».</p> : (
      <>
        {data.organizers.length === 0 && <p className="muted">Чтобы назначить организатора, выберите эту роль для активного аккаунта в разделе «Пользователи».</p>}
        <form className="application-form" onSubmit={save}>
          <TextField select label="Мероприятие" value={eventId} onChange={input => selectEvent(input.target.value)} disabled={busy} required>
            <MenuItem value="" disabled>Выберите мероприятие</MenuItem>
            {data.events.map(item => <MenuItem value={item.id} key={item.id}>
              {item.title} · {formatEventDate(item.date)}
            </MenuItem>)}
          </TextField>
          <TextField select label="Организатор" value={organizerId}
            onChange={input => setOrganizerId(input.target.value)} disabled={!event || busy}>
            <MenuItem value="">Без назначения</MenuItem>
            {organizerId && !data.organizers.some(item => item.id === organizerId) &&
              <MenuItem value={organizerId} disabled>Назначенный аккаунт недоступен</MenuItem>}
            {data.organizers.map(item => <MenuItem value={item.id} key={item.id}>{item.name} · {item.email}</MenuItem>)}
          </TextField>
          <Button type="submit" variant="contained" disabled={busy || !event || (organizerId || null) === event.organizerId}>
            {busy ? 'Сохраняем…' : 'Сохранить назначение'}
          </Button>
        </form>
      </>
    )}
  </section>;
}
