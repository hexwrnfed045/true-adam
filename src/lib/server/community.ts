import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { eventReportDescriptionLimit, eventReportReasons, feedReportReasons } from "@/data/community-report-reasons";
import { getToday } from "@/data/events";
import { assertActiveAdmin, updateUserBlock } from "./auth";
import { database, transaction } from "./db";
import { ApiFailure } from "./http";
import { findProgramEvent } from "./program";

type ContentType = "post" | "comment";
type Content = { id: string; body: string; authorName: string; createdAt: string };
type FeedPost = Content & { commentsCount: number };
type ReportRow = { id: string; targetType: ContentType | "event"; targetId: string; targetTitle: string | null;
  reason: string; description: string | null; preview: string; status: string; reporterName: string;
  authorId: string | null; authorName: string | null; authorBlocked: number | null; contentDeleted: number; createdAt: string };

const initialized = new WeakSet<DatabaseSync>();
const statusNames = ["new", "reviewed", "rejected"];
const day = 24 * 60 * 60 * 1000;

function communityDatabase() {
  const db = database();
  if (initialized.has(db)) return db;
  transaction(() => db.exec(`
    CREATE TABLE IF NOT EXISTS community_posts (
      id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL,
      created_at TEXT NOT NULL, deleted_at TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS community_posts_feed ON community_posts(created_at DESC,id DESC) WHERE deleted_at IS NULL;
    CREATE TABLE IF NOT EXISTS community_comments (
      id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES community_posts(id), author_id TEXT NOT NULL REFERENCES users(id),
      body TEXT NOT NULL, created_at TEXT NOT NULL, deleted_at TEXT
    ) STRICT;
    CREATE INDEX IF NOT EXISTS community_comments_feed ON community_comments(post_id,created_at DESC,id DESC) WHERE deleted_at IS NULL;
    CREATE TABLE IF NOT EXISTS community_reports (
      id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL REFERENCES users(id), author_id TEXT REFERENCES users(id),
      target_type TEXT NOT NULL CHECK(target_type IN ('post','comment','event')), target_id TEXT NOT NULL,
      target_title TEXT, reason TEXT NOT NULL, description TEXT, preview TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','reviewed','rejected')), created_at TEXT NOT NULL,
      CHECK((target_type='event' AND target_title IS NOT NULL AND description IS NOT NULL AND author_id IS NULL)
        OR (target_type<>'event' AND target_title IS NULL AND description IS NULL AND author_id IS NOT NULL)),
      UNIQUE(reporter_id,target_type,target_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS community_reports_queue ON community_reports(status,created_at DESC,id DESC);
    CREATE INDEX IF NOT EXISTS community_reports_target ON community_reports(target_type,target_id) WHERE status='new';
  `));
  initialized.add(db);
  return db;
}

function count(row: unknown) {
  return Number((row as { total: number }).total);
}

function pagination(total: number, requestedPage: number, size: number) {
  const totalPages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(totalPages, Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);
  return { page, totalPages, total, offset: (page - 1) * size };
}

function cleanText(value: unknown, limit: number, message: string) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > limit) throw new ApiFailure(422, message);
  return text;
}

function requireActive(db: DatabaseSync, id: string) {
  if (!db.prepare("SELECT 1 FROM users WHERE id=? AND is_blocked=0").get(id)) throw new ApiFailure(403, "Недостаточно прав.");
}

function requirePost(db: DatabaseSync, id: string) {
  if (!db.prepare("SELECT 1 FROM community_posts WHERE id=? AND deleted_at IS NULL").get(id)) {
    throw new ApiFailure(404, "Публикация не найдена.");
  }
}

const commentsQuery = `
  SELECT c.id,c.body,u.name AS authorName,c.created_at AS createdAt
  FROM community_comments c JOIN users u ON u.id=c.author_id
  WHERE c.post_id=? AND c.deleted_at IS NULL ORDER BY c.created_at DESC,c.id DESC LIMIT ? OFFSET ?
`;

export function listFeed(requestedPage: number) {
  const db = communityDatabase();
  const { offset, ...page } = pagination(count(db.prepare("SELECT COUNT(*) AS total FROM community_posts WHERE deleted_at IS NULL").get()), requestedPage, 10);
  const posts = db.prepare(`
    SELECT p.id,p.body,u.name AS authorName,p.created_at AS createdAt,
      (SELECT COUNT(*) FROM community_comments c WHERE c.post_id=p.id AND c.deleted_at IS NULL) AS commentsCount
    FROM community_posts p JOIN users u ON u.id=p.author_id
    WHERE p.deleted_at IS NULL ORDER BY p.created_at DESC,p.id DESC LIMIT 10 OFFSET ?
  `).all(offset) as unknown as FeedPost[];
  const comments = db.prepare(commentsQuery);
  return { ...page, items: posts.map(post => ({ ...post, comments: comments.all(post.id, 3, 0).map(row => ({ ...row })) as Content[] })) };
}

export function listComments(postId: string, requestedPage: number) {
  const db = communityDatabase();
  requirePost(db, postId);
  const { offset, ...page } = pagination(count(db.prepare("SELECT COUNT(*) AS total FROM community_comments WHERE post_id=? AND deleted_at IS NULL").get(postId)), requestedPage, 20);
  return { ...page, items: db.prepare(commentsQuery).all(postId, 20, offset).map(row => ({ ...row })) as Content[] };
}

export function addPost(actorId: string, value: unknown) {
  const body = cleanText(value, 2000, "Введите текст публикации длиной до 2000 символов.");
  const db = communityDatabase();
  return transaction(() => {
    requireActive(db, actorId);
    const id = randomUUID();
    db.prepare("INSERT INTO community_posts (id,author_id,body,created_at) VALUES (?,?,?,?)").run(id, actorId, body, new Date().toISOString());
    return id;
  });
}

export function addComment(actorId: string, postId: string, value: unknown) {
  const body = cleanText(value, 1000, "Введите текст комментария длиной до 1000 символов.");
  const db = communityDatabase();
  return transaction(() => {
    requireActive(db, actorId);
    requirePost(db, postId);
    const id = randomUUID();
    db.prepare("INSERT INTO community_comments (id,post_id,author_id,body,created_at) VALUES (?,?,?,?,?)").run(id, postId, actorId, body, new Date().toISOString());
    return id;
  });
}

function isContentType(value: unknown): value is ContentType {
  return value === "post" || value === "comment";
}

function contentTarget(db: DatabaseSync, type: ContentType, id: string) {
  const table = type === "post" ? "community_posts" : "community_comments";
  const row = db.prepare(`SELECT author_id AS authorId,body FROM ${table} WHERE id=? AND deleted_at IS NULL`).get(id) as { authorId: string; body: string } | undefined;
  if (!row) throw new ApiFailure(404, "Контент уже удалён или недоступен.");
  return row;
}

export function addReport(reporterId: string, { targetType, targetId, reason, description }: Record<string, unknown>) {
  if (typeof targetId !== "string" || (targetType !== "event" && !isContentType(targetType))) throw new ApiFailure(422, "Выберите, на что хотите пожаловаться.");
  const reasons = targetType === "event" ? eventReportReasons : feedReportReasons;
  if (typeof reason !== "string" || !reasons.some(option => option.value === reason)) throw new ApiFailure(422, "Выберите причину жалобы.");
  const db = communityDatabase();
  return transaction(() => {
    requireActive(db, reporterId);
    const event = targetType === "event" ? findProgramEvent(targetId) : undefined;
    if (targetType === "event" && !event) throw new ApiFailure(404, "Мероприятие не найдено.");
    const content = isContentType(targetType) ? contentTarget(db, targetType, targetId) : undefined;
    const details = event ? cleanText(description, eventReportDescriptionLimit, `Опишите, что произошло. До ${eventReportDescriptionLimit} символов.`) : null;
    const preview = event?.description ?? Array.from(content?.body ?? "").slice(0, 300).join("");
    const id = randomUUID();
    const result = db.prepare(`
      INSERT INTO community_reports (id,reporter_id,author_id,target_type,target_id,target_title,reason,description,preview,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(reporter_id,target_type,target_id) DO NOTHING
    `).run(id, reporterId, content?.authorId ?? null, targetType, targetId, event?.title ?? null, reason, details, preview, new Date().toISOString());
    if (!result.changes) throw new ApiFailure(409, "Вы уже отправили жалобу на этот объект.");
    return id;
  });
}

export function communityOverview() {
  const db = communityDatabase();
  const now = Date.now();
  const registrations = Array.from({ length: 7 }, (_, index) => ({ date: getToday(new Date(now - (6 - index) * day)), count: 0 }));
  const dates = new Map(registrations.map(entry => [entry.date, entry]));
  const recent = db.prepare("SELECT created_at FROM users WHERE created_at>=? AND created_at<=?")
    .all(new Date(now - 7 * day).toISOString(), new Date(now).toISOString()) as { created_at: string }[];
  for (const row of recent) {
    const entry = dates.get(getToday(new Date(row.created_at)));
    if (entry) entry.count += 1;
  }
  return {
    totalUsers: count(db.prepare("SELECT COUNT(*) AS total FROM users").get()),
    newUsers: registrations.reduce((sum, entry) => sum + entry.count, 0),
    totalPosts: count(db.prepare("SELECT COUNT(*) AS total FROM community_posts WHERE deleted_at IS NULL").get()),
    pendingReports: count(db.prepare("SELECT COUNT(*) AS total FROM community_reports WHERE status='new'").get()),
    registrations,
  };
}

export function listReports(requestedPage: number, status: string | null) {
  const db = communityDatabase();
  if (status && !statusNames.includes(status)) throw new ApiFailure(400, "Неизвестный статус жалобы.");
  const filter = status ? "WHERE r.status=?" : "";
  const args = status ? [status] : [];
  const { offset, ...page } = pagination(count(db.prepare(`SELECT COUNT(*) AS total FROM community_reports r ${filter}`).get(...args)), requestedPage, 20);
  const rows = db.prepare(`
    SELECT r.id,r.target_type AS targetType,r.target_id AS targetId,r.target_title AS targetTitle,
      r.reason,r.description,r.preview,r.status,r.created_at AS createdAt,r.author_id AS authorId,
      author.name AS authorName,author.is_blocked AS authorBlocked,reporter.name AS reporterName,
      (COALESCE(p.deleted_at,c.deleted_at) IS NOT NULL) AS contentDeleted
    FROM community_reports r JOIN users reporter ON reporter.id=r.reporter_id
    LEFT JOIN users author ON author.id=r.author_id
    LEFT JOIN community_posts p ON r.target_type='post' AND p.id=r.target_id
    LEFT JOIN community_comments c ON r.target_type='comment' AND c.id=r.target_id
    ${filter} ORDER BY r.created_at DESC,r.id DESC LIMIT 20 OFFSET ?
  `).all(...args, offset) as unknown as ReportRow[];
  return { ...page, items: rows.map(row => ({ ...row, authorBlocked: Boolean(row.authorBlocked), contentDeleted: Boolean(row.contentDeleted) })) };
}

export function listContent(requestedPage: number) {
  const db = communityDatabase();
  const { offset, ...page } = pagination(count(db.prepare(`
    SELECT (SELECT COUNT(*) FROM community_posts WHERE deleted_at IS NULL)
      + (SELECT COUNT(*) FROM community_comments WHERE deleted_at IS NULL) AS total
  `).get()), requestedPage, 20);
  const items = db.prepare(`
    SELECT 'post' AS type,p.id AS id,p.body,u.name AS authorName,p.created_at AS createdAt
    FROM community_posts p JOIN users u ON u.id=p.author_id WHERE p.deleted_at IS NULL
    UNION ALL
    SELECT 'comment' AS type,c.id AS id,c.body,u.name AS authorName,c.created_at AS createdAt
    FROM community_comments c JOIN users u ON u.id=c.author_id WHERE c.deleted_at IS NULL
    ORDER BY createdAt DESC,id DESC LIMIT 20 OFFSET ?
  `).all(offset);
  return { ...page, items };
}

export function listAudit(requestedPage: number) {
  const db = database();
  const { offset, ...page } = pagination(count(db.prepare("SELECT COUNT(*) AS total FROM audit_log WHERE action<>'application.edit'").get()), requestedPage, 20);
  const items = db.prepare(`
    SELECT a.id,COALESCE(u.name,a.actor_id) AS actorName,a.action,a.target_id AS targetId,a.at AS createdAt,a.details
    FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id WHERE a.action<>'application.edit' ORDER BY a.id DESC LIMIT 20 OFFSET ?
  `).all(offset);
  return { ...page, items };
}

function audit(db: DatabaseSync, actorId: string, action: string, target: string, details = "") {
  db.prepare("INSERT INTO audit_log(actor_id,action,target_id,at,details) VALUES(?,?,?,?,?)")
    .run(actorId, action, target, new Date().toISOString(), details);
}

function deleteContent(db: DatabaseSync, type: ContentType, id: string) {
  contentTarget(db, type, id);
  const table = type === "post" ? "community_posts" : "community_comments";
  const now = new Date().toISOString();
  db.prepare(`UPDATE ${table} SET body='',deleted_at=? WHERE id=?`).run(now, id);
  db.prepare("UPDATE community_reports SET status='reviewed' WHERE status='new' AND target_type=? AND target_id=?").run(type, id);
  if (type === "post") {
    db.prepare("UPDATE community_comments SET body='',deleted_at=? WHERE post_id=? AND deleted_at IS NULL").run(now, id);
    db.prepare(`UPDATE community_reports SET status='reviewed' WHERE status='new'
      AND target_type='comment' AND target_id IN (SELECT id FROM community_comments WHERE post_id=?)`).run(id);
  }
}

export function moderateCommunity(actorId: string, { type, id, action, reason }: Record<string, unknown>) {
  if (typeof id !== "string" || (!isContentType(type) && type !== "report")) throw new ApiFailure(422, "Неизвестный объект модерации.");
  const db = communityDatabase();
  transaction(() => {
    assertActiveAdmin(actorId);
    if (isContentType(type) && action === "delete") {
      deleteContent(db, type, id);
      audit(db, actorId, "content_deleted", id, type);
      return;
    }
    if (type !== "report") throw new ApiFailure(422, "Неизвестное действие.");
    const report = db.prepare("SELECT target_type AS type,target_id AS targetId,author_id AS authorId,status FROM community_reports WHERE id=?").get(id) as
      { type: ContentType | "event"; targetId: string; authorId: string | null; status: string } | undefined;
    if (!report) throw new ApiFailure(404, "Жалоба не найдена.");
    if (report.status !== "new") throw new ApiFailure(409, "Жалоба уже обработана.");
    if (action === "reject" || action === "review") {
      db.prepare("UPDATE community_reports SET status=? WHERE id=?").run(action === "reject" ? "rejected" : "reviewed", id);
      audit(db, actorId, action === "reject" ? "report_rejected" : "report_reviewed", id, report.targetId);
      return;
    }
    if (action === "delete_content" && isContentType(report.type)) {
      deleteContent(db, report.type, report.targetId);
      audit(db, actorId, "report_content_deleted", id, report.targetId);
      return;
    }
    if (action === "block_author" && report.authorId) {
      const blockReason = cleanText(reason, 500, "Укажите причину блокировки длиной до 500 символов.");
      updateUserBlock(actorId, report.authorId, blockReason);
      db.prepare("UPDATE community_reports SET status='reviewed' WHERE id=?").run(id);
      audit(db, actorId, "report_author_blocked", id, report.authorId);
      return;
    }
    throw new ApiFailure(422, "Это действие недоступно для выбранной жалобы.");
  });
}
