'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Skeleton, TextField } from '@mui/material';
import type { Application, ApplicationStatus, User } from '@/types/api';
import { ROLE_LABELS } from '@/lib/roles';
import { api, ApiError, jsonRequest } from '@/lib/client-api';
import { APPLICATION_STATUS_LABELS, APPLICATION_TYPE_LABELS } from '@/lib/validation';
import { defaultApplicationFilters, filterApplications } from '@/lib/application-ui';
import { SessionGate } from './account';
import { ApplicationDetails, formatTimestamp, StatusChip } from './application-details';
import { useSession } from './session-provider';
import { ApplicationFilterControls } from './application-filters';
import { CommunityAdmin } from './community-admin';
import { ProgramAdmin } from './program-admin';
import { Arrow } from './site-shell';
import './forms.css';
import './community-admin.css';

const sections = {
  overview: 'Главная',
  applications: 'Заявки',
  program: 'Программа',
  users: 'Пользователи',
  reports: 'Жалобы',
  content: 'Контент',
  audit: 'Журнал действий',
} as const;
type Section = keyof typeof sections;

function ApplicationWorkspace({ userId }: { userId: string }) {
  const { refresh } = useSession();
  const [applications, setApplications] = useState<Application[]>([]);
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
    api<{ applications: Application[] }>('/api/admin/applications', { signal: controller.signal })
      .then(({ applications }) => { if (!controller.signal.aborted) setApplications(applications); })
      .catch(problem => {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Не удалось загрузить заявки.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [userId]);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const data = await api<{ applications: Application[] }>('/api/admin/applications');
      setApplications(data.applications);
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
      const { application } = await jsonRequest<{ application: Application }>(`/api/admin/applications/${review.id}`, 'PATCH', {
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
    setDecision(application.status === 'submitted' ? 'reviewing' : application.status);
    setNote(application.adminNote);
  }

  const filtered = filterApplications(applications, filters);
  const stats = [
    ['Всего заявок', applications.length],
    ['Новые', applications.filter(item => item.status === 'submitted').length],
    ['На рассмотрении', applications.filter(item => item.status === 'reviewing').length],
    ['Принятые', applications.filter(item => item.status === 'accepted').length],
  ] as const;

  return <>
    <div className="community-admin-heading">
      <h2>Заявки</h2>
      <Button onClick={() => void reload()} disabled={loading}>Обновить данные</Button>
    </div>
    <div className="admin-stat-grid">{stats.map(([label, count]) => (
      <div key={label}><span>{label}</span><strong>{count}</strong></div>
    ))}</div>
    {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
    {message && <Alert severity="success" sx={{ mb: 3 }} onClose={() => setMessage('')}>{message}</Alert>}
    <ApplicationFilterControls applications={applications} value={filters} onChange={setFilters} count={filtered.length} loading={loading} />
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
            {item.status !== 'withdrawn' &&
              <Button size="small" variant="outlined" onClick={() => startReview(item)}>Рассмотреть</Button>}
          </div>
        </article>
      )) : <div className="empty-state">
        <h3>{applications.length ? 'Заявки не найдены.' : 'Новых анкет пока нет.'}</h3>
        <p>{applications.length ? 'Измените запрос или фильтры.' : 'После отправки участниками заявки появятся здесь.'}</p>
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
            {(['reviewing', 'accepted', 'rejected', 'waiting'] as const).map(value => <MenuItem key={value} value={value}>{APPLICATION_STATUS_LABELS[value]}</MenuItem>)}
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

function AdminWorkspace({ user }: { user: User }) {
  const isAdmin = user.role === 'admin';
  const [section, setSection] = useState<Section>(isAdmin ? 'overview' : 'applications');
  const [navigationOpen, setNavigationOpen] = useState(false);
  const panel = <>
    <section hidden={section !== 'applications'} aria-labelledby={isAdmin ? 'community-section-applications' : undefined}>
      <ApplicationWorkspace userId={user.id} />
    </section>
    {isAdmin && section !== 'applications' &&
      <section aria-labelledby={`community-section-${section}`}>
        {section === 'program' ? <ProgramAdmin /> : <CommunityAdmin key={section} section={section} user={user} />}
      </section>}
  </>;

  return <>
    <div className="page-heading">
      <p className="eyebrow">RUNWAY / КОМАНДА АГЕНТСТВА</p>
      <h1>{isAdmin ? 'Управление платформой.' : 'Модерация заявок.'}</h1>
      <p>{isAdmin ? 'Программа, заявки, аккаунты и модерация сообщества.' : 'Проверяйте анкеты и фотографии, сохраняйте решения и отвечайте участникам.'}</p>
    </div>
    <div className="account-toolbar">
      <span className="tag">{ROLE_LABELS[user.role]}</span>
      <Link className="text-link" href="/account">Мой кабинет <Arrow /></Link>
    </div>
    {isAdmin ? <div className="community-admin-layout">
      <aside className="community-admin-sidebar" data-open={navigationOpen}>
        <Button className="community-admin-toggle" size="small" type="button" variant="outlined"
          onClick={() => setNavigationOpen(value => !value)} aria-expanded={navigationOpen} aria-controls="community-admin-navigation">
          <span aria-hidden="true">☰</span> Разделы
        </Button>
        <nav id="community-admin-navigation" aria-label="Разделы управления">
          {(Object.keys(sections) as Section[]).map(value => (
            <Button key={value} id={`community-section-${value}`} aria-current={section === value ? 'true' : undefined}
              onClick={() => { setSection(value); setNavigationOpen(false); }}
              variant={section === value ? 'contained' : 'text'}>{sections[value]}</Button>
          ))}
        </nav>
      </aside>
      <div className="community-admin-main">{panel}</div>
    </div> : panel}
  </>;
}

export function Admin() {
  return <main id="main-content" className="page-shell account-section">
    <SessionGate admin>{user => <AdminWorkspace key={`${user.id}:${user.role}`} user={user} />}</SessionGate>
  </main>;
}
