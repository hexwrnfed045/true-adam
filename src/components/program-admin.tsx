import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Alert, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, MenuItem, Skeleton, Tab, Tabs, TextField,
} from '@mui/material';
import { formatEventDate, getEventStatus, getToday, type RunwayEvent } from '@/data/events';
import { isCourseAvailable, type Course } from '@/data/courses';
import type { ProgramRecord } from '@/types/program';
import { api, ApiError, jsonRequest } from '@/lib/client-api';
import './program-admin.css';

const endpoint = '/api/admin/program';
const eventTypes = ['Кастинг', 'Показ', 'Съёмка'] as const;
const eventStatuses = ['Открыт набор', 'Закрыто', 'Отменено', 'Завершено'] as const;
type Kind = ProgramRecord['kind'];
type Edit = { kind: Kind; item?: ProgramRecord };
type Mutation = { kind: Kind; data: unknown } | {
  kind: Kind; id: string; action: 'update' | 'archive' | 'restore'; expectedUpdatedAt: string | null; data?: unknown;
};
type Confirmation = { title: string; description: string; request: Mutation; success: string; danger?: boolean };
type Save = (request: Mutation, message: string) => Promise<void>;

const names = { event: 'мероприятие', course: 'курс' };
const dateOptions: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };

function value(fields: FormData, key: string) {
  return String(fields.get(key) ?? '').trim();
}

function lines(fields: FormData, key: string) {
  return value(fields, key).split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
}

function programData(form: HTMLFormElement, kind: Kind) {
  const fields = new FormData(form);
  const common = {
    title: value(fields, 'title'),
    date: value(fields, 'date'),
    image: value(fields, 'image'),
    description: value(fields, 'description'),
  };
  if (kind === 'course') return {
    ...common,
    duration: value(fields, 'duration'),
    price: value(fields, 'price'),
    teacher: value(fields, 'teacher'),
    format: value(fields, 'format'),
    program: lines(fields, 'program'),
    schedule: lines(fields, 'schedule'),
    registrationClosed: fields.has('registrationClosed'),
  };
  const type = value(fields, 'type');
  return {
    ...common,
    type,
    time: value(fields, 'time'),
    deadline: value(fields, 'deadline'),
    city: value(fields, 'city'),
    venue: value(fields, 'venue'),
    organizer: value(fields, 'organizer'),
    status: value(fields, 'status'),
    requirements: lines(fields, 'requirements'),
    openToPublic: type === 'Показ' && fields.has('openToPublic'),
    seats: type === 'Показ' ? Number(value(fields, 'seats')) : 0,
  };
}

function ProgramEditor({ edit, save, onClose }: { edit: Edit; save: Save; onClose: () => void }) {
  const { kind, item } = edit;
  const event = item?.kind === 'event' ? item.data : null;
  const course = item?.kind === 'course' ? item.data : null;
  const [type, setType] = useState<RunwayEvent['type']>(event?.type ?? 'Кастинг');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [validation, setValidation] = useState<Record<string, string>>({});
  const [stale, setStale] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale) return;
    const data = programData(event.currentTarget, kind);
    setBusy(true);
    setError('');
    setValidation({});
    try {
      await save(item
        ? { kind, id: item.data.id, action: 'update', expectedUpdatedAt: item.updatedAt, data }
        : { kind, data }, item ? 'Изменения сохранены.' : 'Запись добавлена в программу.');
      onClose();
    } catch (problem) {
      const conflict = !!item && problem instanceof ApiError && problem.status === 409;
      setStale(conflict);
      setError(conflict
        ? 'Запись изменилась. Закройте форму и откройте обновлённую карточку перед сохранением.'
        : problem instanceof Error ? problem.message : 'Не удалось сохранить запись.');
      if (problem instanceof ApiError) setValidation(problem.fieldErrors);
      setBusy(false);
    }
  }

  function field(name: string, label: string, initial = '', options: {
    type?: 'text' | 'date' | 'time' | 'number';
    maxLength?: number;
    multiline?: boolean;
    helper?: string;
    stretch?: boolean;
    required?: boolean;
  } = {}) {
    const { type = 'text', maxLength = 200, multiline, helper, stretch, required = true } = options;
    return <TextField name={name} label={label} type={type} defaultValue={initial} required={required} fullWidth
      disabled={busy} multiline={multiline} minRows={multiline ? 3 : undefined}
      className={stretch ? 'program-admin-field-wide' : undefined}
      error={Boolean(validation[name])} helperText={validation[name] || helper}
      slotProps={{
        ...(type === 'date' || type === 'time' ? { inputLabel: { shrink: true } } : {}),
        htmlInput: type === 'number' ? { min: 0, max: 10000, step: 1 } : { maxLength },
      }} />;
  }

  return <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="md" aria-labelledby="program-editor-title">
    <form className="program-admin-editor" onSubmit={submit}>
      <DialogTitle id="program-editor-title">{item ? 'Редактировать' : 'Создать'} {names[kind]}</DialogTitle>
      <DialogContent className="program-admin-editor-content">
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <div className="program-admin-fields">
          {field('title', 'Название', item?.data.title, { stretch: true, maxLength: 160 })}
          {field('date', kind === 'event' ? 'Дата мероприятия' : 'Дата начала', item?.data.date, { type: 'date' })}
          {kind === 'event' ? <>
            {field('time', 'Время', event?.time, { type: 'time' })}
            <TextField select name="type" label="Тип мероприятия" value={type} disabled={busy}
              error={Boolean(validation.type)} helperText={validation.type}
              onChange={input => setType(input.target.value as RunwayEvent['type'])}>
              {eventTypes.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
            </TextField>
            <TextField select name="status" label="Статус" defaultValue={event?.status ?? 'Открыт набор'} disabled={busy}
              error={Boolean(validation.status)} helperText={validation.status}>
              {eventStatuses.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
            </TextField>
            {field('city', 'Город', event?.city, { maxLength: 100 })}
            {field('venue', 'Площадка', event?.venue)}
            {field('deadline', 'Срок подачи заявок', event?.deadline, { type: 'date' })}
            {field('organizer', 'Организатор', event?.organizer, { maxLength: 160 })}
            {type === 'Показ' && <>
              <FormControlLabel control={<Checkbox name="openToPublic" defaultChecked={event?.openToPublic} disabled={busy} />}
                label="Разрешить зрительскую запись" />
              {field('seats', 'Мест для зрителей', String(event?.seats ?? 0), { type: 'number' })}
            </>}
          </> : <>
            {field('teacher', 'Преподаватель', course?.teacher, { maxLength: 160 })}
            {field('duration', 'Продолжительность', course?.duration, { maxLength: 120 })}
            {field('price', 'Стоимость', course?.price, { maxLength: 100 })}
            {field('format', 'Формат и место', course?.format, { stretch: true })}
            <FormControlLabel className="program-admin-field-wide" control={<Checkbox name="registrationClosed"
              defaultChecked={course?.registrationClosed} disabled={busy} />} label="Закрыть приём заявок" />
          </>}
          {field('image', 'Изображение', item?.data.image ?? (kind === 'event' ? '/images/hero-runway.jpg' : '/images/academy-01.jpg'), {
            stretch: true, helper: 'Путь к существующему файлу в /images/.',
          })}
          {field('description', 'Описание', item?.data.description, { stretch: true, multiline: true, maxLength: 4000 })}
          {kind === 'event'
            ? field('requirements', 'Требования', event?.requirements.join('\n'), {
              stretch: true, multiline: true, maxLength: 6019, helper: 'Один пункт на строку.', required: false,
            })
            : <>
              {field('program', 'Программа курса', course?.program.join('\n'), {
                stretch: true, multiline: true, maxLength: 6019, helper: 'Один пункт на строку.', required: false,
              })}
              {field('schedule', 'Расписание', course?.schedule.join('\n'), {
                stretch: true, multiline: true, maxLength: 6019, helper: 'Один пункт на строку.', required: false,
              })}
            </>}
        </div>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>{stale ? 'Закрыть' : 'Отмена'}</Button>
        <Button type="submit" variant="contained" disabled={busy || stale}>{busy ? 'Сохраняем…' : 'Сохранить'}</Button>
      </DialogActions>
    </form>
  </Dialog>;
}

function ProgramConfirm({ confirmation, save, onClose }: {
  confirmation: Confirmation; save: Save; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);

  async function submit() {
    if (busy || stale) return;
    setBusy(true);
    setError('');
    try {
      await save(confirmation.request, confirmation.success);
      onClose();
    } catch (problem) {
      const conflict = problem instanceof ApiError && problem.status === 409;
      setStale(conflict);
      setError(conflict ? 'Запись изменилась. Проверьте обновлённую карточку.' :
        problem instanceof Error ? problem.message : 'Не удалось выполнить действие.');
      setBusy(false);
    }
  }

  return <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm" aria-labelledby="program-confirm-title">
    <DialogTitle id="program-confirm-title">{confirmation.title}?</DialogTitle>
    <DialogContent>
      <p>{confirmation.description}</p>
      {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={busy}>{stale ? 'Закрыть' : 'Отмена'}</Button>
      <Button onClick={() => void submit()} color={confirmation.danger ? 'error' : 'primary'} variant="contained"
        disabled={busy || stale}>{busy ? 'Сохраняем…' : confirmation.title}</Button>
    </DialogActions>
  </Dialog>;
}

function registrationOpen(item: ProgramRecord, today: string) {
  if (item.archived) return false;
  if (item.kind === 'course') return isCourseAvailable(item.data, today);
  return getEventStatus(item.data, today) === 'Открыт набор';
}

function canChangeRegistration(item: ProgramRecord, today: string) {
  if (item.archived || item.data.date < today) return false;
  if (item.kind === 'course') return true;
  return item.data.deadline >= today && (item.data.status === 'Открыт набор' || item.data.status === 'Закрыто');
}

function registrationChange(item: ProgramRecord, today: string): Confirmation {
  const close = registrationOpen(item, today);
  const data: RunwayEvent | Course = item.kind === 'event'
    ? { ...item.data, status: close ? 'Закрыто' : 'Открыт набор' }
    : { ...item.data, registrationClosed: close };
  return {
    title: close ? 'Закрыть запись' : 'Открыть запись',
    description: close ? `Новые заявки на «${item.data.title}» приниматься не будут.`
      : `Посетители снова смогут подавать заявки на «${item.data.title}».`,
    request: { kind: item.kind, id: item.data.id, action: 'update', data, expectedUpdatedAt: item.updatedAt },
    success: close ? 'Запись закрыта.' : 'Запись открыта.',
  };
}

function archiveChange(item: ProgramRecord): Confirmation {
  return {
    title: item.archived ? 'Восстановить' : 'Перенести в архив',
    description: item.archived
      ? `«${item.data.title}» вернётся в программу. Доступность записи зависит от дат и статуса.`
      : `«${item.data.title}» исчезнет из программы сайта. Ранее поданные заявки сохранятся.`,
    request: { kind: item.kind, id: item.data.id, action: item.archived ? 'restore' : 'archive', expectedUpdatedAt: item.updatedAt },
    success: item.archived ? 'Запись восстановлена.' : 'Запись перенесена в архив.',
    danger: !item.archived,
  };
}

export function ProgramAdmin() {
  const [items, setItems] = useState<ProgramRecord[]>([]);
  const [kind, setKind] = useState<Kind>('event');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [visibility, setVisibility] = useState('active');
  const [registration, setRegistration] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<{ items: ProgramRecord[] }>(endpoint, { signal: controller.signal })
      .then(({ items }) => { if (!controller.signal.aborted) setItems(items); })
      .catch(problem => {
        if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'Не удалось открыть программу.');
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  function reload() {
    setLoading(true);
    setError('');
    setRevision(value => value + 1);
  }

  const save: Save = async (request, success) => {
    setMessage('');
    try {
      const { item } = await jsonRequest<{ item: ProgramRecord }>(endpoint, 'action' in request ? 'PATCH' : 'POST', request);
      setItems(old => [...old.filter(entry => entry.kind !== item.kind || entry.data.id !== item.data.id), item]);
      setMessage(success);
    } catch (problem) {
      if (problem instanceof ApiError && problem.status === 409) reload();
      throw problem;
    }
  };

  const today = getToday();
  const search = query.trim().toLocaleLowerCase('ru-RU');
  const visible = items.filter(item => {
    if (item.kind !== kind || (visibility === 'active' && item.archived) || (visibility === 'archived' && !item.archived)) return false;
    if (item.kind === 'event' && type && item.data.type !== type) return false;
    if (registration && registrationOpen(item, today) !== (registration === 'open')) return false;
    const context = item.kind === 'event' ? `${item.data.city} ${item.data.organizer}` : item.data.teacher;
    return `${item.data.title} ${item.data.id} ${context}`.toLocaleLowerCase('ru-RU').includes(search);
  }).sort((left, right) => left.data.date.localeCompare(right.data.date) || left.data.title.localeCompare(right.data.title, 'ru'));

  return <>
    <div className="community-admin-heading">
      <h2>Программа</h2>
      <Button variant="contained" onClick={() => setEdit({ kind })} disabled={loading || Boolean(error)}>
        Создать {names[kind]}
      </Button>
    </div>
    <Tabs value={kind} onChange={(_, value: Kind) => { setKind(value); setQuery(''); }}
      aria-label="Разделы программы" className="program-admin-tabs">
      <Tab value="event" label="Мероприятия" id="program-tab-event" aria-controls="program-results" />
      <Tab value="course" label="Курсы" id="program-tab-course" aria-controls="program-results" />
    </Tabs>
    <div role="tabpanel" id="program-results" aria-labelledby={`program-tab-${kind}`}>
      <div className="program-admin-filters">
        <TextField type="search" size="small" label="Поиск по программе" value={query} onChange={event => setQuery(event.target.value)} />
        {kind === 'event' && <TextField select label="Тип мероприятия" size="small" value={type} onChange={event => setType(event.target.value)}>
          <MenuItem value="">Все типы</MenuItem>
          {eventTypes.map(value => <MenuItem key={value} value={value}>{value}</MenuItem>)}
        </TextField>}
        <TextField select label="Публикация" size="small" value={visibility} onChange={event => setVisibility(event.target.value)}>
          <MenuItem value="active">В программе</MenuItem><MenuItem value="archived">В архиве</MenuItem><MenuItem value="all">Все записи</MenuItem>
        </TextField>
        <TextField select label="Запись" size="small" value={registration} onChange={event => setRegistration(event.target.value)}>
          <MenuItem value="">Любой статус</MenuItem><MenuItem value="open">Приём открыт</MenuItem><MenuItem value="closed">Приём закрыт</MenuItem>
        </TextField>
      </div>
      {message && <Alert severity="success" onClose={() => setMessage('')} sx={{ mb: 2 }}>{message}</Alert>}
      {error && <Alert severity="error" action={<Button onClick={reload}>Повторить</Button>}>{error}</Alert>}
      {loading ? <div aria-busy="true" aria-label="Загрузка программы"><Skeleton height={90} /><Skeleton height={90} /></div> :
        !error && (visible.length ? <div className="community-admin-records">
          {visible.map(item => {
            const open = registrationOpen(item, today);
            return <article className="community-admin-record" key={item.data.id}>
              <div className="community-admin-record-top">
                <div>
                  <p className="eyebrow">{item.kind === 'event' ? item.data.type : 'Курс'}</p>
                  <h3>{item.data.title}</h3>
                  <p className="community-admin-meta">
                    <time dateTime={item.data.date}>{formatEventDate(item.data.date, dateOptions)}</time>
                    {item.kind === 'event' ? ` · ${item.data.time} · ${item.data.city}` : ` · ${item.data.teacher}`}
                  </p>
                </div>
                <div className="program-admin-statuses">
                  {item.archived && <Chip size="small" label="В архиве" />}
                  <Chip size="small" variant="outlined" color={open ? 'success' : 'default'}
                    label={item.kind === 'event' && !item.archived ? getEventStatus(item.data, today) : open ? 'Запись открыта' : 'Запись закрыта'} />
                </div>
              </div>
              <div className="community-admin-actions">
                <Button size="small" onClick={() => setEdit({ kind: item.kind, item })}>Редактировать</Button>
                {canChangeRegistration(item, today) && <Button size="small"
                  onClick={() => setConfirmation(registrationChange(item, today))}>{open ? 'Закрыть запись' : 'Открыть запись'}</Button>}
                <Button size="small" color={item.archived ? 'primary' : 'error'}
                  onClick={() => setConfirmation(archiveChange(item))}>{item.archived ? 'Восстановить' : 'В архив'}</Button>
                {!item.archived && item.kind === 'event' &&
                  <Button size="small" component={Link} href={`/events/${encodeURIComponent(item.data.id)}`}>Открыть на сайте</Button>}
              </div>
            </article>;
          })}
        </div> : <div className="empty-state"><p>По этим фильтрам записей нет.</p></div>)}
    </div>
    {edit && <ProgramEditor edit={edit} save={save} onClose={() => setEdit(null)} />}
    {confirmation && <ProgramConfirm confirmation={confirmation} save={save} onClose={() => setConfirmation(null)} />}
  </>;
}
