'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Skeleton, TextField } from '@mui/material';
import type { Application, ApplicationStatus } from '@/types/api';
import { formatEventDate } from '@/data/events';
import { api, ApiError, jsonRequest } from '@/lib/client-api';
import { APPLICATION_STATUS_LABELS, APPLICATION_TYPE_LABELS } from '@/lib/validation';
import { defaultApplicationFilters, filterApplications } from '@/lib/application-ui';
import { ApplicationDetails, formatTimestamp, StatusChip } from './application-details';
import { useSession } from './session-provider';
import { ApplicationFilterControls } from './application-filters';
import { Arrow } from './site-shell';
import './forms.css';
import './community-admin.css';

type ManagedEvent = { id: string; title: string; date: string; reviewOpen: boolean };
type WorkspaceData = { applications: Application[]; events?: ManagedEvent[] };
const staffDecisions = ['reviewing', 'accepted', 'rejected', 'waiting'] as const;
const organizerDecisions = ['accepted', 'rejected'] as const;
const pendingStatuses = new Set<ApplicationStatus>(['submitted', 'reviewing', 'waiting']);

export function ApplicationWorkspace({ userId, organizer = false }: { userId: string; organizer?: boolean }) {
  const { refresh } = useSession();
  const endpoint = organizer ? '/api/organizer/applications' : '/api/admin/applications';
  const [applications, setApplications] = useState<Application[]>([]);
  const [events, setEvents] = useState<ManagedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [filters, setFilters] = useState({ ...defaultApplicationFilters });
  const [detail, setDetail] = useState<Application | null>(null);
  const [review, setReview] = useState<Application | null>(null);
  const [decision, setDecision] = useState<ApplicationStatus>('reviewing');
  const [note, setNote] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api<WorkspaceData>(endpoint, { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        setApplications(data.applications);
        setEvents(data.events ?? []);
      })
      .catch(problem => {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Не удалось загрузить заявки.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [userId, endpoint]);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const data = await api<WorkspaceData>(endpoint);
      setApplications(data.applications);
      setEvents(data.events ?? []);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Не удалось загрузить данные.');
      if (problem instanceof ApiError && [401, 403].includes(problem.status)) await refresh();
    } finally {
      setLoading(false);
    }
  }

  async function saveReview() {
    if (!review || busy) return;
    setReviewError('');
    setBusy(true);
    setError('');
    setMessage('');

    try {
      const { application } = await jsonRequest<{ application: Application }>(`${endpoint}/${encodeURIComponent(review.id)}`, 'PATCH', {
        status: decision, note, expectedUpdatedAt: review.updatedAt,
      });
      setApplications(old => old.map(item => item.id === application.id ? application : item));
      if (detail?.id === application.id) setDetail(application);
      setReview(null);
      setMessage(`Решение по ${application.reference} сохранено.`);
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 409) {
        setReview(null);
        setDetail(null);
        await reload();
        setError('Заявка изменилась. Откройте обновлённую анкету перед решением.');
      } else {
        setReviewError(problem instanceof Error ? problem.message : 'Не удалось сохранить решение.');
        if (problem instanceof ApiError && [401, 403].includes(problem.status)) await refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  function startReview(application: Application) {
    setReviewError('');
    setReview(application);
    setDecision(organizer ? 'accepted' : application.status === 'submitted' ? 'reviewing' : application.status);
    setNote(organizer ? '' : application.adminNote);
  }

  const reviewable = new Set(events.filter(event => event.reviewOpen).map(event => event.id));
  const canReview = (application: Application) => organizer
    ? pendingStatuses.has(application.status) && reviewable.has(application.targetId ?? '')
    : application.status !== 'withdrawn';
  const decisions = organizer ? organizerDecisions : staffDecisions;
  const filtered = filterApplications(applications, filters);
  const stats = [
    ['Всего заявок', applications.length],
    ['Новые', applications.filter(item => item.status === 'submitted').length],
    ['На рассмотрении', applications.filter(item => item.status === 'reviewing').length],
    ['Принятые', applications.filter(item => item.status === 'accepted').length],
  ] as const;

  return <>
    {organizer && events.length > 0 && (
      <section aria-labelledby="organized-events" className="mb-4">
        <h2 id="organized-events">Мои мероприятия</h2>
        <ul className="list-unstyled role-action-grid">
          {events.map(event => <li className="role-action-card" key={event.id}>
            <h3><Link href={`/events/${encodeURIComponent(event.id)}`}>{event.title}</Link></h3>
            <p><time dateTime={event.date}>{formatEventDate(event.date)}</time>{!event.reviewOpen && ' · Рассмотрение завершено'}</p>
          </li>)}
        </ul>
      </section>
    )}
    <div className="community-admin-heading">
      <h2>Заявки</h2>
      <Button onClick={() => void reload()} disabled={loading}>Обновить данные</Button>
    </div>
    <div className="admin-stat-grid">{stats.map(([label, count]) => (
      <div key={label}><span>{label}</span><strong>{count}</strong></div>
    ))}</div>
    {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
    {message && <Alert severity="success" sx={{ mb: 3 }} onClose={() => setMessage('')}>{message}</Alert>}
    {(!organizer || applications.length > 0) && <ApplicationFilterControls applications={applications} value={filters} onChange={setFilters} count={filtered.length} loading={loading} />}
    {loading ? <div aria-busy="true"><Skeleton height={90} /><Skeleton height={90} /><Skeleton height={90} /></div> :
      filtered.length ? filtered.map(item => (
        <article className="account-record admin-record" key={item.id}>
          <div>
            <p className="eyebrow">{item.reference} / {APPLICATION_TYPE_LABELS[item.type]}</p>
            <h3><button className="record-title-button" onClick={() => setDetail(item)}>{item.title} <Arrow /></button></h3>
            <p><strong>{item.name}</strong> · {item.city} · {item.email}{item.age != null && ` · Возраст ${item.age}`}</p>
            <p>{formatTimestamp(item.createdAt)}{item.photos.length ? ` · ${item.photos.length} фото` : ''}</p>
          </div>
          <div className="record-actions">
            <StatusChip status={item.status} />
            <Button size="small" onClick={() => setDetail(item)}>Открыть анкету</Button>
            {canReview(item) &&
              <Button size="small" variant="outlined" onClick={() => startReview(item)}>Рассмотреть</Button>}
          </div>
        </article>
      )) : <div className="empty-state">
        <h3>{applications.length ? 'Заявки не найдены.' : organizer && !events.length && !error ? 'Пока нет назначенных мероприятий' : 'Новых анкет пока нет.'}</h3>
        <p>{applications.length ? 'Измените запрос или фильтры.' : organizer && !events.length && !error
          ? 'Когда администратор назначит вам мероприятие, здесь появятся связанные с ним заявки.'
          : 'После отправки участниками заявки появятся здесь.'}</p>
        {applications.length > 0 && <Button onClick={() => setFilters({ ...defaultApplicationFilters })}>Сбросить фильтры</Button>}
      </div>}
    <ApplicationDetails application={detail} onClose={() => setDetail(null)} />
    <Dialog open={!!review} onClose={() => !busy && setReview(null)} fullWidth maxWidth="sm" aria-labelledby="review-title">
      <DialogTitle id="review-title">Рассмотрение {review?.reference}</DialogTitle>
      <DialogContent>
        {reviewError && <Alert severity="error" sx={{ mb: 2 }}>{reviewError}</Alert>}
        <p className="muted">{review?.name} · {review?.title}</p>
        <div className="application-form">
          <TextField select label="Решение" value={decision} onChange={event => setDecision(event.target.value as ApplicationStatus)} disabled={busy}>
            {decisions.map(value => <MenuItem key={value} value={value}>
              {organizer ? (value === 'accepted' ? 'Принять' : 'Отклонить') : APPLICATION_STATUS_LABELS[value]}
            </MenuItem>)}
          </TextField>
          <TextField label="Ответ участнику" value={note} onChange={event => setNote(event.target.value)} multiline minRows={4}
            slotProps={{ htmlInput: { maxLength: 2000 } }} helperText="Комментарий увидит автор заявки." disabled={busy} />
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setReview(null)} disabled={busy}>Отмена</Button>
        <Button variant="contained" onClick={() => void saveReview()} disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить решение'}</Button>
      </DialogActions>
    </Dialog>
  </>;
}
