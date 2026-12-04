import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  Alert, Avatar, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Skeleton, TextField,
} from '@mui/material';
import { api, jsonRequest } from '@/lib/client-api';
import { ACCOUNT_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/roles';
import { eventReportReasons, feedReportReasons } from '@/data/community-report-reasons';
import type { User, UserRole } from '@/types/api';
import { formatTimestamp } from './application-details';

type CommunitySection = 'overview' | 'users' | 'reports' | 'content' | 'audit';
type Pagination = { page: number; totalPages: number; total: number };
type PageResult<T> = Pagination & { items: T[] };
type ManagedUser = User & { isBlocked: boolean; blockedReason: string | null };
type UserResult = Pagination & { users: ManagedUser[] };
type Target = 'event' | 'post' | 'comment';
type ReportStatus = 'new' | 'reviewed' | 'rejected';
type Report = {
  id: string;
  targetType: Target;
  targetId: string;
  targetTitle: string | null;
  reason: string;
  description: string | null;
  preview: string;
  status: ReportStatus;
  reporterName: string;
  authorName: string | null;
  authorId: string | null;
  authorBlocked: boolean;
  contentDeleted: boolean;
  createdAt: string;
};
type Content = { id: string; type: 'post' | 'comment'; body: string; authorName: string; createdAt: string };
type AuditItem = { id: number; actorName: string | null; action: string; targetId: string; details: string | null; createdAt: string };
type Stats = {
  totalUsers: number; newUsers: number; totalPosts: number; pendingReports: number;
  registrations: { date: string; count: number }[];
};
type Resource<T> = { data: T } | { error: string };
type Operation = {
  title: string;
  description: string;
  success: string;
  requiresReason?: boolean;
  danger?: boolean;
  save: (reason: string) => Promise<unknown>;
};

const headings = { overview: 'Главная', users: 'Пользователи', reports: 'Жалобы', content: 'Контент', audit: 'Журнал действий' };
const targetLabels = { event: 'Мероприятие', post: 'Публикация', comment: 'Комментарий' };
const reportStatuses = {
  new: { label: 'Новая', color: 'warning' },
  reviewed: { label: 'Рассмотрена', color: 'success' },
  rejected: { label: 'Отклонена', color: 'default' },
} as const;
const reportReasons = new Map<string, string>(
  [...feedReportReasons, ...eventReportReasons].map(({ value, label }) => [value, label]),
);
const auditActions: Record<string, string> = {
  'user.role': 'Изменена роль пользователя',
  'user.block': 'Пользователь заблокирован',
  'user.unblock': 'Пользователь разблокирован',
  'application.review': 'Заявка рассмотрена',
  'application.edit': 'Заявка обновлена',
  'program.event.created': 'Мероприятие создано',
  'program.event.updated': 'Мероприятие обновлено',
  'program.event.archived': 'Мероприятие перенесено в архив',
  'program.event.restored': 'Мероприятие восстановлено',
  'program.course.created': 'Курс создан',
  'program.course.updated': 'Курс обновлён',
  'program.course.archived': 'Курс перенесён в архив',
  'program.course.restored': 'Курс восстановлен',
  report_reviewed: 'Жалоба рассмотрена',
  report_rejected: 'Жалоба отклонена',
  report_content_deleted: 'Контент удалён по жалобе',
  report_author_blocked: 'Автор заблокирован по жалобе',
  content_deleted: 'Контент удалён',
};
const chartDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function useResource<T>(url: string, revision: number) {
  const key = `${revision}:${url}`;
  const [result, setResult] = useState<{ key: string; resource: Resource<T> }>();
  useEffect(() => {
    const request = new AbortController();
    api<T>(url, { signal: request.signal }).then(data => {
      if (!request.signal.aborted) setResult({ key, resource: { data } });
    }).catch(problem => {
      if (!request.signal.aborted) {
        setResult({ key, resource: { error: problem instanceof Error ? problem.message : 'Не удалось загрузить данные.' } });
      }
    });
    return () => request.abort();
  }, [key, url]);
  return result?.key === key ? result.resource : null;
}

function ResultState({ error, reload }: { error?: string; reload: () => void }) {
  return error ? <Alert severity="error" action={<Button onClick={reload}>Повторить</Button>}>{error}</Alert> :
    <div aria-busy="true" aria-label="Загрузка данных"><Skeleton height={80} /><Skeleton height={80} /><Skeleton height={80} /></div>;
}

function Pager({ data, setPage }: { data: Pagination; setPage: (page: number) => void }) {
  if (data.totalPages <= 1) return null;
  return <nav className="community-admin-pager" aria-label="Страницы результатов">
    <span>Страница {data.page} из {data.totalPages}</span>
    <div>
      <Button disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Назад</Button>
      <Button disabled={data.page >= data.totalPages} onClick={() => setPage(data.page + 1)}>Далее</Button>
    </div>
  </nav>;
}

function communityPath(section: CommunitySection, page?: number, filters: Record<string, string> = {}) {
  const params = new URLSearchParams({ section, ...filters });
  if (page) params.set('page', String(page));
  return `/api/admin/community?${params}`;
}

function SearchFilter({ label, query, onSearch, onReset }: {
  label: string; query: string; onSearch: (query: string) => void; onReset: () => void;
}) {
  return <form key={query} onSubmit={event => {
    event.preventDefault();
    onSearch(String(new FormData(event.currentTarget).get('q') ?? '').trim());
  }}>
    <TextField name="q" label={label} type="search" size="small" defaultValue={query}
      slotProps={{ htmlInput: { maxLength: 200 } }} />
    <Button type="submit" variant="outlined">Найти</Button>
    <Button type="reset" onClick={onReset}>Сбросить</Button>
  </form>;
}

function SortFilter({ value, onChange, users = false }: {
  value: string; onChange: (value: string) => void; users?: boolean;
}) {
  return <TextField select label="Сортировка" size="small" value={value}
    onChange={event => onChange(event.target.value)}>
    <MenuItem value="newest">Сначала новые</MenuItem>
    <MenuItem value="oldest">Сначала старые</MenuItem>
    {users && <MenuItem value="name-asc">По имени А–Я</MenuItem>}
    {users && <MenuItem value="name-desc">По имени Я–А</MenuItem>}
  </TextField>;
}

function Empty({ children }: { children: ReactNode }) {
  return <div className="empty-state"><p>{children}</p></div>;
}

type SectionProps = { revision: number; reload: () => void };
type ActionProps = SectionProps & { open: (operation: Operation) => void };

function Overview({ revision, reload }: SectionProps) {
  const result = useResource<Stats>(communityPath('overview'), revision);
  if (!result || 'error' in result) return <ResultState error={result?.error} reload={reload} />;
  const stats = result.data;
  const metrics = [
    ['Всего пользователей', stats.totalUsers],
    ['Новых за 7 дней', stats.newUsers],
    ['Публикаций', stats.totalPosts],
    ['Жалоб в ожидании', stats.pendingReports],
  ] as const;
  const maximum = Math.max(1, ...stats.registrations.map(item => item.count));

  return <>
    <dl className="admin-stat-grid community-admin-metrics">
      {metrics.map(([label, number]) => <div key={label}><dt>{label}</dt><dd>{number.toLocaleString('ru-RU')}</dd></div>)}
    </dl>
    <figure className="community-admin-chart">
      <figcaption>Регистрации по дням</figcaption>
      <ol aria-label="Регистрации за последние семь дней">
        {stats.registrations.map(({ date, count }) => <li key={date}>
          <div className="community-admin-column">
            <strong>{count}</strong>
            <span aria-hidden="true" style={{ height: `${count / maximum * 77}%` }} />
          </div>
          <time dateTime={date}>{chartDate.format(new Date(`${date}T00:00:00Z`))}</time>
        </li>)}
      </ol>
    </figure>
  </>;
}

function Confirm({ operation, onClose, onSuccess }: {
  operation: Operation; onClose: () => void; onSuccess: (message: string) => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (operation.requiresReason && !reason.trim())) return;
    setBusy(true);
    setError('');
    try {
      await operation.save(reason.trim());
      onSuccess(operation.success);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Не удалось выполнить действие.');
      setBusy(false);
    }
  }

  return <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm" aria-labelledby="community-confirm-title">
    <form onSubmit={submit}>
      <DialogTitle id="community-confirm-title">{operation.title}?</DialogTitle>
      <DialogContent>
        <p>{operation.description}</p>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {operation.requiresReason && <TextField label="Причина блокировки" required fullWidth multiline minRows={3}
          value={reason} onChange={event => setReason(event.target.value)} disabled={busy}
          slotProps={{ htmlInput: { maxLength: 500 } }} sx={{ mt: 1 }} />}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>Отмена</Button>
        <Button type="submit" color={operation.danger ? 'error' : 'primary'} variant="contained"
          disabled={busy || (operation.requiresReason && !reason.trim())}>{busy ? 'Сохраняем…' : operation.title}</Button>
      </DialogActions>
    </form>
  </Dialog>;
}

function RoleDialog({ person, onClose, onSuccess }: {
  person: ManagedUser; onClose: () => void; onSuccess: (message: string) => void;
}) {
  const [role, setRole] = useState(person.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || role === person.role) return;
    setBusy(true);
    setError('');
    try {
      await jsonRequest(`/api/admin/users/${encodeURIComponent(person.id)}`, 'PATCH', { role });
      onSuccess('Права доступа обновлены.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Не удалось изменить права.');
      setBusy(false);
    }
  }

  return <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm" aria-labelledby="community-role-title">
    <form onSubmit={submit}>
      <DialogTitle id="community-role-title">Роль пользователя</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <p>{person.name} · {person.email}</p>
        <TextField select fullWidth label="Тип аккаунта" value={role} disabled={busy}
          onChange={event => setRole(event.target.value as UserRole)} helperText={ROLE_DESCRIPTIONS[role]} sx={{ mt: 1 }}>
          {ACCOUNT_ROLES.map(value => <MenuItem key={value} value={value}>{ROLE_LABELS[value]}</MenuItem>)}
        </TextField>
        <p className="community-admin-meta">Права обновятся сразу после сохранения.</p>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>Отмена</Button>
        <Button type="submit" variant="contained" disabled={busy || role === person.role}>Сохранить роль</Button>
      </DialogActions>
    </form>
  </Dialog>;
}

function userOperation(person: ManagedUser): Operation {
  const path = `/api/admin/users/${encodeURIComponent(person.id)}`;
  if (person.isBlocked) return {
    title: 'Разблокировать',
    description: `Пользователь «${person.name}» снова сможет войти в аккаунт.`,
    success: 'Аккаунт разблокирован.',
    save: () => jsonRequest(path, 'PATCH', { action: 'unblock' }),
  };
  return {
    title: 'Заблокировать',
    description: `Сеансы пользователя «${person.name}» завершатся. При попытке входа он увидит причину блокировки.`,
    success: 'Аккаунт заблокирован.',
    danger: true,
    requiresReason: true,
    save: reason => jsonRequest(path, 'PATCH', { action: 'block', reason }),
  };
}

function TableCell({ label, children }: { label: string; children: ReactNode }) {
  return <td role="cell"><span aria-hidden="true" className="community-mobile-label">{label}</span><div>{children}</div></td>;
}

function Users({ revision, reload, open, userId, onSuccess }: ActionProps & {
  userId: string; onSuccess: (message: string) => void;
}) {
  const [page, setPage] = useState(1);
  const [q, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [roleTarget, setRoleTarget] = useState<ManagedUser | null>(null);
  const params = new URLSearchParams({ page: String(page), q, role, status, sort });
  const result = useResource<UserResult>(`/api/admin/users?${params}`, revision);
  const columns = ['Имя', 'Email', 'Роль', 'Регистрация', 'Статус', 'Действия'];

  function reset() {
    setPage(1);
    setQuery('');
    setRole('');
    setStatus('');
    setSort('newest');
  }

  return <>
    <div className="community-admin-filters">
      <SearchFilter label="Имя или email" query={q} onSearch={value => { setPage(1); setQuery(value); }} onReset={reset} />
      <TextField select label="Роль" size="small" value={role} onChange={event => { setPage(1); setRole(event.target.value); }}>
        <MenuItem value="">Все роли</MenuItem>
        <MenuItem value="user">Без прав администратора</MenuItem>
        {ACCOUNT_ROLES.map(value => <MenuItem key={value} value={value}>{ROLE_LABELS[value]}</MenuItem>)}
      </TextField>
      <TextField select label="Статус" size="small" value={status} onChange={event => { setPage(1); setStatus(event.target.value); }}>
        <MenuItem value="">Все статусы</MenuItem>
        <MenuItem value="active">Активные</MenuItem>
        <MenuItem value="blocked">Заблокированные</MenuItem>
      </TextField>
      <SortFilter users value={sort} onChange={value => { setPage(1); setSort(value); }} />
    </div>
    {result && 'data' in result && <p className="community-admin-count" role="status">Найдено {result.data.total}</p>}
    {!result || 'error' in result ? <ResultState error={result?.error} reload={reload} /> :
      result.data.users.length === 0 ? <Empty>Пользователи не найдены. Измените условия поиска или сбросьте фильтры.</Empty> : <>
        <table className="community-admin-table" aria-label="Пользователи" role="table">
          <thead role="rowgroup"><tr role="row">{columns.map(label => <th key={label} scope="col" role="columnheader">{label}</th>)}</tr></thead>
          <tbody role="rowgroup">{result.data.users.map(person => (
            <tr key={person.id} role="row">
              <TableCell label="Имя">
                <div className="community-user-name">
                  <Avatar aria-hidden="true" sx={{ width: 32, height: 32, fontSize: 12 }}>
                    {person.name.trim().split(/\s+/u).slice(0, 2).map(word => Array.from(word)[0]).join('')}
                  </Avatar>
                  <strong>{person.name}{person.id === userId ? ' · вы' : ''}</strong>
                </div>
              </TableCell>
              <TableCell label="Email">{person.email}</TableCell>
              <TableCell label="Роль">{ROLE_LABELS[person.role]}</TableCell>
              <TableCell label="Регистрация"><time dateTime={person.createdAt}>{formatTimestamp(person.createdAt)}</time></TableCell>
              <TableCell label="Статус">
                <Chip size="small" color={person.isBlocked ? 'error' : 'success'} variant="outlined"
                  label={person.isBlocked ? 'Заблокирован' : 'Активен'} />
                {person.isBlocked && person.blockedReason && <small className="community-block-reason">{person.blockedReason}</small>}
              </TableCell>
              <TableCell label="Действия">
                {person.id === userId ? '—' : <div className="community-admin-actions">
                  <Button size="small" onClick={() => setRoleTarget(person)}>Изменить роль</Button>
                  <Button size="small" color={person.isBlocked ? 'primary' : 'error'}
                    onClick={() => open(userOperation(person))}>{person.isBlocked ? 'Разблокировать' : 'Заблокировать'}</Button>
                </div>}
              </TableCell>
            </tr>
          ))}</tbody>
        </table>
        <Pager data={result.data} setPage={setPage} />
      </>}
    {roleTarget && <RoleDialog person={roleTarget} onClose={() => setRoleTarget(null)} onSuccess={message => {
      setRoleTarget(null);
      onSuccess(message);
    }} />}
  </>;
}

function reportOperations(report: Report, userId: string): Operation[] {
  const request = (action: string, reason?: string) => jsonRequest('/api/admin/community', 'PATCH', {
    type: 'report', id: report.id, action, reason,
  });
  const operations: Operation[] = [{
    title: 'Отметить рассмотренной',
    description: 'Жалоба будет отмечена рассмотренной.',
    success: 'Жалоба рассмотрена.',
    save: () => request('review'),
  }, {
    title: 'Отклонить жалобу',
    description: 'Статус жалобы изменится на «Отклонена».',
    success: 'Жалоба отклонена.',
    save: () => request('reject'),
  }];
  if (report.targetType === 'event') return operations;
  if (!report.contentDeleted) operations.push({
    title: 'Удалить контент',
    description: 'Контент исчезнет из ленты, а жалоба будет отмечена рассмотренной.',
    success: 'Контент удалён, жалоба рассмотрена.',
    danger: true,
    save: () => request('delete_content'),
  });
  if (report.authorId && report.authorId !== userId && !report.authorBlocked) operations.push({
    title: 'Заблокировать автора',
    description: `Сеансы пользователя «${report.authorName}» завершатся. При попытке входа он увидит причину блокировки.`,
    success: 'Автор заблокирован, жалоба рассмотрена.',
    danger: true,
    requiresReason: true,
    save: reason => request('block_author', reason),
  });
  return operations;
}

function Reports({ revision, reload, open, userId }: ActionProps & { userId: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('newest');
  const result = useResource<PageResult<Report>>(communityPath('reports', page, { status, type, sort }), revision);
  return <>
    <div className="community-admin-filters">
      <TextField select label="Статус жалобы" size="small" value={status}
        onChange={event => { setPage(1); setStatus(event.target.value); }}>
        <MenuItem value="">Все статусы</MenuItem>
        {Object.entries(reportStatuses).map(([value, entry]) => <MenuItem key={value} value={value}>{entry.label}</MenuItem>)}
      </TextField>
      <TextField select label="Тип жалобы" size="small" value={type}
        onChange={event => { setPage(1); setType(event.target.value); }}>
        <MenuItem value="">Все типы</MenuItem>
        {Object.entries(targetLabels).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
      </TextField>
      <SortFilter value={sort} onChange={value => { setPage(1); setSort(value); }} />
      <Button onClick={() => { setPage(1); setStatus(''); setType(''); setSort('newest'); }}>Сбросить</Button>
    </div>
    {result && 'data' in result && <p className="community-admin-count" role="status">Найдено {result.data.total}</p>}
    {!result || 'error' in result ? <ResultState error={result?.error} reload={reload} /> :
      result.data.items.length === 0 ? <Empty>Жалоб по выбранным условиям нет.</Empty> : <>
        <div className="community-admin-records">
          {result.data.items.map(report => <article key={report.id} className="community-admin-record">
            <div className="community-admin-record-top">
              <div>
                <p className="eyebrow">{targetLabels[report.targetType]}</p>
                <h3>{report.targetType === 'event'
                  ? <Link href={`/events/${encodeURIComponent(report.targetId)}`}>{report.targetTitle ?? 'Открыть мероприятие'}</Link>
                  : report.authorName || targetLabels[report.targetType]}</h3>
              </div>
              <Chip size="small" variant="outlined" color={reportStatuses[report.status].color} label={reportStatuses[report.status].label} />
            </div>
            <p className="community-admin-meta">
              {reportReasons.get(report.reason) ?? report.reason} · {report.reporterName} · <time dateTime={report.createdAt}>{formatTimestamp(report.createdAt)}</time>
            </p>
            {report.preview && <blockquote>{report.preview}</blockquote>}
            {report.contentDeleted && <Chip size="small" variant="outlined" color="error" label="Контент удалён" />}
            {report.description && <div className="community-report-description"><strong>Описание жалобы</strong><p>{report.description}</p></div>}
            {report.status === 'new' && <div className="community-admin-actions">
              {reportOperations(report, userId).map(operation => <Button key={operation.title} size="small" color={operation.danger ? 'error' : 'primary'}
                onClick={() => open(operation)}>{operation.title}</Button>)}
            </div>}
          </article>)}
        </div>
        <Pager data={result.data} setPage={setPage} />
      </>}
  </>;
}

function ContentList({ revision, reload, open }: ActionProps) {
  const [page, setPage] = useState(1);
  const [q, setQuery] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('newest');
  const result = useResource<PageResult<Content>>(communityPath('content', page, { q, type, sort }), revision);
  return <>
    <div className="community-admin-filters">
      <SearchFilter label="Текст или автор" query={q} onSearch={value => { setPage(1); setQuery(value); }}
        onReset={() => { setPage(1); setQuery(''); setType(''); setSort('newest'); }} />
      <TextField select label="Тип контента" size="small" value={type}
        onChange={event => { setPage(1); setType(event.target.value); }}>
        <MenuItem value="">Все типы</MenuItem>
        <MenuItem value="post">Публикация</MenuItem>
        <MenuItem value="comment">Комментарий</MenuItem>
      </TextField>
      <SortFilter value={sort} onChange={value => { setPage(1); setSort(value); }} />
    </div>
    {result && 'data' in result && <p className="community-admin-count" role="status">Найдено {result.data.total}</p>}
    {!result || 'error' in result ? <ResultState error={result?.error} reload={reload} /> :
      result.data.items.length === 0 ? <Empty>По выбранным условиям контента нет.</Empty> : <>
    <div className="community-admin-records">
      {result.data.items.map(item => <article key={`${item.type}:${item.id}`} className="community-admin-record">
        <div className="community-admin-record-top">
          <div>
            <p className="eyebrow">{targetLabels[item.type]}</p>
            <h3>{item.authorName}</h3>
            <p className="community-admin-meta"><time dateTime={item.createdAt}>{formatTimestamp(item.createdAt)}</time></p>
          </div>
          <Button size="small" color="error" onClick={() => open({
            title: item.type === 'post' ? 'Удалить публикацию' : 'Удалить комментарий',
            description: item.type === 'post' ? 'Публикация и её комментарии исчезнут из ленты.' : 'Комментарий исчезнет из ленты.',
            success: 'Контент удалён.',
            danger: true,
            save: () => jsonRequest('/api/admin/community', 'PATCH', { type: item.type, id: item.id, action: 'delete' }),
          })}>Удалить</Button>
        </div>
        <blockquote>{item.body}</blockquote>
      </article>)}
    </div>
    <Pager data={result.data} setPage={setPage} />
    </>}
  </>;
}

function Audit({ revision, reload }: SectionProps) {
  const [page, setPage] = useState(1);
  const [q, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const result = useResource<PageResult<AuditItem>>(communityPath('audit', page, { q, sort }), revision);
  return <>
    <div className="community-admin-filters">
      <SearchFilter label="Участник или объект" query={q} onSearch={value => { setPage(1); setQuery(value); }}
        onReset={() => { setPage(1); setQuery(''); setSort('newest'); }} />
      <SortFilter value={sort} onChange={value => { setPage(1); setSort(value); }} />
    </div>
    {result && 'data' in result && <p className="community-admin-count" role="status">Найдено {result.data.total}</p>}
    {!result || 'error' in result ? <ResultState error={result?.error} reload={reload} /> :
      result.data.items.length === 0 ? <Empty>По выбранным условиям действий нет.</Empty> : <>
    <ol className="community-admin-records community-admin-audit">
      {result.data.items.map(item => <li key={item.id} className="community-admin-record">
        <h3>{auditActions[item.action] ?? item.action}</h3>
        <p><strong>{item.actorName ?? 'Терминал'}</strong> · <time dateTime={item.createdAt}>{formatTimestamp(item.createdAt)}</time></p>
        <p className="community-admin-meta">{item.targetId}</p>
        {item.details && <p className="community-audit-details">{item.action === 'user.role' ? ROLE_LABELS[item.details as UserRole] ?? item.details : item.details}</p>}
      </li>)}
    </ol>
    <Pager data={result.data} setPage={setPage} />
    </>}
  </>;
}

export function CommunityAdmin({ section, user }: { section: CommunitySection; user: User }) {
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState('');
  const [operation, setOperation] = useState<Operation | null>(null);
  const reload = () => setRevision(value => value + 1);
  function onSuccess(message: string) {
    setOperation(null);
    setMessage(message);
    reload();
  }
  function open(operation: Operation) {
    setMessage('');
    setOperation(operation);
  }
  const source = { revision, reload };

  return <>
    <div className="community-admin-heading">
      <h2>{headings[section]}</h2>
      {section === 'content' && <Link href="/feed" className="text-link">Открыть ленту</Link>}
    </div>
    {message && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMessage('')}>{message}</Alert>}
    {section === 'overview' && <Overview {...source} />}
    {section === 'users' && <Users {...source} userId={user.id} open={open} onSuccess={onSuccess} />}
    {section === 'reports' && <Reports {...source} userId={user.id} open={open} />}
    {section === 'content' && <ContentList {...source} open={open} />}
    {section === 'audit' && <Audit {...source} />}
    {operation && <Confirm operation={operation} onClose={() => setOperation(null)} onSuccess={onSuccess} />}
  </>;
}
