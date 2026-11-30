import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { eventReportReasons } from "@/data/event-report.mjs";
import { AdminDate, AdminTable, Badge, Cell, Pagination, RequestState } from "./admin-controls";
import {
  adminListPath, useAdminResource, type AdminAction, type AuditRecord, type Content,
  type DashboardStats, type PageResult, type Report, type ReportStatus, type User,
} from "./admin-data";

type AdminSource = { revision: number; reload: () => void };
type AdminListActions = AdminSource & { onAction: (action: AdminAction) => void };

const calendarDay = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" });
const metrics = [
  ["totalUsers", "Всего пользователей"],
  ["newUsers", "Новых за 7 дней"],
  ["totalPosts", "Постов"],
  ["pendingReports", "Жалоб в ожидании"],
] as const;

export function AdminOverview({ revision, reload }: AdminSource) {
  const result = useAdminResource<DashboardStats>("/api/admin/stats", revision);
  if (!result || "error" in result) return <RequestState error={result?.error} onRetry={reload} />;

  const stats = result.data;
  const max = Math.max(1, ...stats.registrations.map(({ count }) => count));

  return (
    <>
      <dl className="admin-metrics">
        {metrics.map(([key, label]) => (
          <div key={key}><dt>{label}</dt><dd>{stats[key].toLocaleString("ru-RU")}</dd></div>
        ))}
      </dl>
      <figure className="admin-chart">
        <figcaption>
          <h3>Регистрации по дням</h3>
          <p>Последние 7 дней</p>
        </figcaption>
        <ol aria-label="Количество регистраций за каждый день">
          {stats.registrations.map(({ date, count }) => (
            <li key={date}>
              <div className="admin-chart-column">
                <span className="admin-chart-value">{count}</span>
                <span className="admin-chart-bar" aria-hidden="true" style={{ height: `${count / max * 78}%` }} />
              </div>
              <time dateTime={date}>{calendarDay.format(new Date(`${date}T00:00:00Z`))}</time>
            </li>
          ))}
        </ol>
      </figure>
    </>
  );
}

function UserAvatar({ user }: { user: User }) {
  const [unavailable, setUnavailable] = useState(false);
  const initials = user.name.trim().split(/\s+/u).slice(0, 2).map((part) => Array.from(part)[0]).join("");
  return (
    <span className="admin-avatar" aria-hidden="true">
      {user.avatarUrl && !unavailable
        ? <Image src={user.avatarUrl} alt="" width={36} height={36} unoptimized onError={() => setUnavailable(true)} />
        : initials}
    </span>
  );
}

function userActions(user: User): AdminAction[] {
  const path = `/api/admin/users/${encodeURIComponent(user.id)}`;
  const role = user.role === "admin" ? {
    action: "revoke",
    label: "Снять админку",
    description: `Аккаунт «${user.name}» потеряет доступ к админ-панели.`,
    success: "Права администратора сняты.",
    danger: true,
  } : {
    action: "grant",
    label: "Сделать админом",
    description: `Аккаунт «${user.name}» получит доступ к админ-панели и модерации.`,
    success: "Права администратора выданы.",
  };
  const access = user.isBlocked ? {
    action: "unblock",
    label: "Разблокировать",
    description: `Аккаунт «${user.name}» снова сможет войти на сайт.`,
    success: "Аккаунт разблокирован.",
  } : {
    action: "block",
    label: "Заблокировать",
    description: `Сеансы аккаунта «${user.name}» завершатся. При попытке входа пользователь увидит причину блокировки.`,
    success: "Аккаунт заблокирован.",
    danger: true,
    requiresReason: true,
  };
  return [{ path, ...role }, { path, ...access }];
}

const userColumns = ["Имя", "Email", "Роль", "Регистрация", "Статус", "Действия"];

export function AdminUsers({ revision, reload, currentAccountId, onAction }: AdminListActions & { currentAccountId: string }) {
  const [page, setPage] = useState(1);
  const [q, setQuery] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const result = useAdminResource<PageResult<User>>(adminListPath("users", page, { q, role, status }), revision);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setQuery(String(values.get("q") ?? "").trim());
    setPage(1);
  }

  return (
    <>
      <div className="admin-filters">
        <form className="admin-search" onSubmit={search}>
          <label className="admin-field">
            <span>Поиск</span>
            <input name="q" type="search" maxLength={200} placeholder="Имя или email" />
          </label>
          <button className="admin-button admin-button-primary" type="submit">Найти</button>
        </form>
        <label className="admin-field">
          <span>Роль</span>
          <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }}>
            <option value="">Все роли</option><option value="user">Пользователь</option><option value="admin">Администратор</option>
          </select>
        </label>
        <label className="admin-field">
          <span>Статус</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">Все статусы</option><option value="active">Активен</option><option value="blocked">Заблокирован</option>
          </select>
        </label>
      </div>
      {!result || "error" in result ? <RequestState error={result?.error} onRetry={reload} /> : (
        <>
          <p className="admin-result-count" role="status">Найдено {result.data.total.toLocaleString("ru-RU")}</p>
          {result.data.items.length === 0 ? <p className="admin-empty">Пользователи не найдены.</p> : (
            <AdminTable headers={userColumns} label="Пользователи">
              {result.data.items.map((user) => (
                <tr key={user.id} role="row">
                  <Cell label="Имя">
                    <div className="admin-user"><UserAvatar user={user} /><div><strong>{user.name}</strong>{user.id === currentAccountId && <small>Вы</small>}</div></div>
                  </Cell>
                  <Cell label="Email">{user.email}</Cell>
                  <Cell label="Роль"><Badge tone="neutral">{user.role === "admin" ? "Администратор" : "Пользователь"}</Badge></Cell>
                  <Cell label="Регистрация"><AdminDate timestamp={user.createdAt} /></Cell>
                  <Cell label="Статус">
                    <Badge tone={user.isBlocked ? "red" : "green"}>{user.isBlocked ? "Заблокирован" : "Активен"}</Badge>
                    {user.isBlocked && user.blockedReason && <small className="admin-blocked-reason">{user.blockedReason}</small>}
                  </Cell>
                  <Cell label="Действия">
                    {user.id === currentAccountId ? <span aria-label="Действия недоступны">—</span> : (
                      <div className="admin-actions">{userActions(user).map((action) => (
                        <ActionButton key={action.action} action={action} onClick={onAction} />
                      ))}</div>
                    )}
                  </Cell>
                </tr>
              ))}
            </AdminTable>
          )}
          <Pagination data={result.data} onPage={setPage} />
        </>
      )}
    </>
  );
}

const reportReasons: Record<string, string> = { spam: "Спам", abuse: "Оскорбления", inappropriate: "Неприемлемый контент", other: "Другая причина" };
const reportStatuses: Record<ReportStatus, { label: string; tone: "green" | "amber" | "neutral" }> = {
  new: { label: "Новая", tone: "amber" },
  reviewed: { label: "Рассмотрена", tone: "green" },
  rejected: { label: "Отклонена", tone: "neutral" },
};
const contentLabels = { post: "Пост", comment: "Комментарий" };
const reportTargetLabels = { ...contentLabels, event: "Мероприятие" };

function reportReasonLabel({ targetType, reason }: Report) {
  const eventReason = targetType === "event"
    ? eventReportReasons.find(({ value }) => value === reason)
    : undefined;
  return eventReason?.label ?? reportReasons[reason] ?? reason;
}

function reportActions(report: Report, currentAccountId: string): AdminAction[] {
  const path = `/api/admin/reports/${encodeURIComponent(report.id)}`;
  const reject: AdminAction = {
    path,
    action: "reject",
    label: "Отклонить жалобу",
    description: "Статус жалобы изменится на «Отклонена».",
    success: "Жалоба отклонена.",
  };
  if (report.targetType === "event") return [{
    path,
    action: "review",
    label: "Отметить рассмотренной",
    description: "Статус жалобы изменится на «Рассмотрена».",
    success: "Жалоба рассмотрена.",
  }, reject];

  const actions = [reject];
  if (!report.contentDeleted) actions.unshift({
    path,
    action: "delete_content",
    label: "Удалить контент",
    description: "Контент будет удалён из ленты, а жалоба получит статус «Рассмотрена».",
    success: "Контент удалён, жалоба рассмотрена.",
    danger: true,
  });
  if (report.authorId && report.authorName && !report.authorBlocked && report.authorId !== currentAccountId) actions.push({
    path,
    action: "block_author",
    label: "Заблокировать автора",
    description: `Сеансы аккаунта «${report.authorName}» завершатся. При попытке входа автор увидит причину блокировки.`,
    success: "Автор заблокирован, жалоба рассмотрена.",
    danger: true,
    requiresReason: true,
  });
  return actions;
}

function ActionButton({ action, onClick }: { action: AdminAction; onClick: (action: AdminAction) => void }) {
  return <button className={`admin-button admin-button-small${action.danger ? " admin-button-risk" : ""}`} type="button" onClick={() => onClick(action)}>{action.label}</button>;
}

const reportColumns = ["Контент", "Причина", "Жалоба от", "Статус", "Действия"];

export function AdminReports({ revision, reload, currentAccountId, onAction }: AdminListActions & { currentAccountId: string }) {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const result = useAdminResource<PageResult<Report>>(adminListPath("reports", page, { status }), revision);

  return (
    <>
      <div className="admin-filters">
        <label className="admin-field">
          <span>Статус жалобы</span>
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">Все статусы</option>
            {Object.entries(reportStatuses).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {!result || "error" in result ? <RequestState error={result?.error} onRetry={reload} /> : (
        <>
          {result.data.items.length === 0 ? <p className="admin-empty">Жалоб нет.</p> : (
            <AdminTable headers={reportColumns} label="Жалобы">
              {result.data.items.map((report) => (
                <tr key={report.id} role="row">
                  <Cell label="Контент" className="admin-preview-cell">
                    <strong>{reportTargetLabels[report.targetType]}</strong>
                    {report.targetType === "event" ? (
                      <Link className="admin-event-title" href={`/events/${encodeURIComponent(report.targetId)}`}>
                        {report.targetTitle ?? "Открыть мероприятие"}
                      </Link>
                    ) : report.authorName && <small>{report.authorName}</small>}
                    {report.preview && <blockquote className="admin-preview">{report.preview}</blockquote>}
                    {report.contentDeleted && <Badge tone="red">Контент удалён</Badge>}
                    {report.description && (
                      <div className="admin-report-description">
                        <strong>Описание жалобы</strong>
                        <p>{report.description}</p>
                      </div>
                    )}
                  </Cell>
                  <Cell label="Причина">{reportReasonLabel(report)}</Cell>
                  <Cell label="Жалоба от">{report.reporterName}<small><AdminDate timestamp={report.createdAt} /></small></Cell>
                  <Cell label="Статус"><Badge tone={reportStatuses[report.status].tone}>{reportStatuses[report.status].label}</Badge></Cell>
                  <Cell label="Действия">
                    {report.status === "new" ? (
                      <div className="admin-actions">{reportActions(report, currentAccountId).map((action) => (
                        <ActionButton key={action.action} action={action} onClick={onAction} />
                      ))}</div>
                    ) : <span aria-label="Жалоба обработана">—</span>}
                  </Cell>
                </tr>
              ))}
            </AdminTable>
          )}
          <Pagination data={result.data} onPage={setPage} />
        </>
      )}
    </>
  );
}

const contentColumns = ["Тип", "Текст", "Автор", "Дата", "Действия"];

export function AdminContent({ revision, reload, onAction }: AdminListActions) {
  const [page, setPage] = useState(1);
  const result = useAdminResource<PageResult<Content>>(adminListPath("content", page), revision);
  if (!result || "error" in result) return <RequestState error={result?.error} onRetry={reload} />;

  return (
    <>
      {result.data.items.length === 0 ? <p className="admin-empty">Постов и комментариев пока нет.</p> : (
        <AdminTable headers={contentColumns} label="Контент ленты">
          {result.data.items.map((item) => (
            <tr key={`${item.type}:${item.id}`} role="row">
              <Cell label="Тип"><Badge tone="neutral">{contentLabels[item.type]}</Badge></Cell>
              <Cell label="Текст" className="admin-preview-cell"><p className="admin-preview">{item.body}</p></Cell>
              <Cell label="Автор">{item.authorName}</Cell>
              <Cell label="Дата"><AdminDate timestamp={item.createdAt} /></Cell>
              <Cell label="Действия"><ActionButton action={{
                path: `/api/admin/content/${item.type}/${encodeURIComponent(item.id)}`,
                method: "DELETE",
                label: item.type === "post" ? "Удалить пост" : "Удалить комментарий",
                description: item.type === "post" ? "Пост и его комментарии исчезнут из ленты." : "Комментарий исчезнет из ленты.",
                success: "Контент удалён.",
                danger: true,
              }} onClick={onAction} /></Cell>
            </tr>
          ))}
        </AdminTable>
      )}
      <Pagination data={result.data} onPage={setPage} />
    </>
  );
}

const auditActions: Record<string, string> = {
  grant_admin: "Права администратора выданы",
  revoke_admin: "Права администратора сняты",
  block_user: "Пользователь заблокирован",
  unblock_user: "Пользователь разблокирован",
  content_deleted: "Контент удалён",
  report_reviewed: "Жалоба рассмотрена",
  report_rejected: "Жалоба отклонена",
  report_author_blocked: "Автор заблокирован по жалобе",
  report_content_deleted: "Контент удалён по жалобе",
};
const auditTargets: Record<string, string> = { ...reportTargetLabels, user: "Аккаунт", report: "Жалоба" };
const auditColumns = ["Когда", "Кто", "Действие", "Объект"];

export function AdminAudit({ revision, reload }: AdminSource) {
  const [page, setPage] = useState(1);
  const result = useAdminResource<PageResult<AuditRecord>>(adminListPath("audit", page), revision);
  if (!result || "error" in result) return <RequestState error={result?.error} onRetry={reload} />;

  return (
    <>
      {result.data.items.length === 0 ? <p className="admin-empty">Действий пока нет.</p> : (
        <AdminTable headers={auditColumns} label="Журнал действий">
          {result.data.items.map((entry) => (
            <tr key={entry.id} role="row">
              <Cell label="Когда"><AdminDate timestamp={entry.createdAt} /></Cell>
              <Cell label="Кто"><strong>{entry.actorName ?? "Терминал"}</strong>{entry.actorEmail && <small>{entry.actorEmail}</small>}</Cell>
              <Cell label="Действие"><strong>{auditActions[entry.action] ?? entry.action}</strong>{entry.details && <small>{entry.details}</small>}</Cell>
              <Cell label="Объект">{auditTargets[entry.targetType] ?? entry.targetType}<small>{entry.targetId}</small></Cell>
            </tr>
          ))}
        </AdminTable>
      )}
      <Pagination data={result.data} onPage={setPage} />
    </>
  );
}
