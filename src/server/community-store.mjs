import { randomUUID } from "node:crypto";
import { eventReportDescriptionLimit, eventReportReasons } from "../data/event-report.mjs";
import { accountTransaction, withAccountDatabase } from "./account-store.mjs";
import { AdminError, assertActiveAdmin, updateAdminUserInTransaction, writeAdminAudit } from "./admin-account-store.mjs";

/** @typedef {import('node:sqlite').DatabaseSync} Database */
/** @typedef {"post" | "comment"} ContentType */
/** @typedef {{type: ContentType, id: string, preview: string} | {type: "event", id: string, preview: string, title: string, description: string}} ReportTarget */
/** @typedef {{id: string, body: string, authorName: string, createdAt: number}} Content */
/** @typedef {Content & {comments: Content[], commentsCount: number}} FeedPost */
const feedPageSize = 10;
const commentsPageSize = 20;
const initialComments = 3;
const adminPageSize = 20;
const dayMs = 86_400_000;
const calendarDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Qyzylorda", year: "numeric", month: "2-digit", day: "2-digit" });
const reportReasons = new Set(["spam", "abuse", "inappropriate", "other"]);
const eventReasons = new Set(eventReportReasons.map(({ value }) => value));
const reportStatuses = new Set(["new", "reviewed", "rejected"]);

function getPage(requested, total, pageSize) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Number.isSafeInteger(requested) && requested > 0 ? requested : 1);
  return { total, page, totalPages };
}

function cleanBody(value, limit) {
  const body = typeof value === "string" ? value.trim() : "";
  if (!body || body.length > limit) throw new AdminError(400, `Введите текст длиной до ${limit} символов.`);
  return body;
}

/** @param {Database} db @param {string} accountId */
function requireActiveAccount(db, accountId) {
  const account = db.prepare("SELECT 1 FROM accounts WHERE id = ? AND is_blocked = 0").get(accountId);
  if (!account) throw new AdminError(403, "Доступ запрещён.");
}

/** @param {Database} db @param {string} id */
function requirePost(db, id) {
  if (!db.prepare("SELECT 1 FROM community_posts WHERE id = ? AND deleted_at IS NULL").get(id)) {
    throw new AdminError(404, "Публикация не найдена.");
  }
}

const commentSelect = `
  SELECT c.id, c.body, a.name AS authorName, c.created_at AS createdAt
  FROM community_comments c JOIN accounts a ON a.id = c.author_id
  WHERE c.post_id = ? AND c.deleted_at IS NULL
  ORDER BY c.created_at DESC, c.id DESC LIMIT ? OFFSET ?
`;

/** @param {number} requestedPage @returns {{items: FeedPost[], page: number, totalPages: number, total: number}} */
export function listFeed(requestedPage = 1) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    const count = db.prepare("SELECT COUNT(*) AS size FROM community_posts WHERE deleted_at IS NULL");
    const page = getPage(requestedPage, count.get().size, feedPageSize);
    const posts = db.prepare(`
      SELECT p.id, p.body, a.name AS authorName, p.created_at AS createdAt,
        (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL) AS commentsCount
      FROM community_posts p JOIN accounts a ON a.id = p.author_id
      WHERE p.deleted_at IS NULL ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?
    `).all(feedPageSize, (page.page - 1) * feedPageSize);
    const comments = db.prepare(commentSelect);
    return { ...page, items: posts.map((post) => ({
      ...post,
      comments: comments.all(post.id, initialComments, 0).map((comment) => ({ ...comment })),
    })) };
  }, { readOnly: true }));
}

/** @param {string} postId @param {number} requestedPage @returns {{items: Content[], page: number, totalPages: number, total: number}} */
export function listComments(postId, requestedPage = 1) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    requirePost(db, postId);
    const count = db.prepare("SELECT COUNT(*) AS size FROM community_comments WHERE post_id = ? AND deleted_at IS NULL");
    const page = getPage(requestedPage, count.get(postId).size, commentsPageSize);
    const items = db.prepare(commentSelect).all(postId, commentsPageSize, (page.page - 1) * commentsPageSize);
    return { ...page, items: items.map((comment) => ({ ...comment })) };
  }, { readOnly: true }));
}

/** @param {string} actorId @param {unknown} body */
export function addPost(actorId, body) {
  const text = cleanBody(body, 2000);
  return withAccountDatabase((db) => accountTransaction(db, () => {
    requireActiveAccount(db, actorId);
    const id = randomUUID();
    db.prepare("INSERT INTO community_posts (id, author_id, body, created_at) VALUES (?, ?, ?, ?)")
      .run(id, actorId, text, Date.now());
    return id;
  }));
}

/** @param {string} actorId @param {string} postId @param {unknown} body */
export function addComment(actorId, postId, body) {
  const text = cleanBody(body, 1000);
  return withAccountDatabase((db) => accountTransaction(db, () => {
    requireActiveAccount(db, actorId);
    requirePost(db, postId);
    const id = randomUUID();
    db.prepare("INSERT INTO community_comments (id, post_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(id, postId, actorId, text, Date.now());
    return id;
  }));
}

/** @param {unknown} type @returns {type is ContentType} */
export function isCommunityContentType(type) {
  return type === "post" || type === "comment";
}

/** @param {Database} db @param {ContentType} type @param {string} id */
function findActiveContent(db, type, id) {
  const table = type === "post" ? "community_posts" : "community_comments";
  return db.prepare(`SELECT body, author_id AS authorId FROM ${table} WHERE id = ? AND deleted_at IS NULL`).get(id);
}

/** @param {unknown} reason @param {Set<string>} supportedReasons */
function validateReportReason(reason, supportedReasons) {
  if (typeof reason !== "string" || !supportedReasons.has(reason)) {
    throw new AdminError(400, "Выберите причину жалобы.");
  }
  return reason;
}

/** @param {Database} db @param {string} reporterId @param {string} reason @param {ReportTarget} target */
function insertReport(db, reporterId, reason, target) {
  const id = randomUUID();
  const event = target.type === "event" ? target : null;
  const result = db.prepare(`
    INSERT INTO community_reports (id, post_id, comment_id, event_id, event_title, reporter_id, reason, preview, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
  `).run(id, target.type === "post" ? target.id : null, target.type === "comment" ? target.id : null,
    event?.id ?? null, event?.title ?? null, reporterId, reason, target.preview, event?.description ?? null, Date.now());
  if (!result.changes) {
    const label = target.type === "event" ? "это мероприятие" : "этот контент";
    throw new AdminError(409, `Вы уже отправили жалобу на ${label}.`);
  }
  return id;
}

/** @param {string} reporterId @param {unknown} type @param {unknown} targetId @param {unknown} reason */
export function addReport(reporterId, type, targetId, reason) {
  const selectedReason = validateReportReason(reason, reportReasons);
  if (!isCommunityContentType(type) || typeof targetId !== "string") {
    throw new AdminError(400, "Выберите причину жалобы.");
  }
  return withAccountDatabase((db) => accountTransaction(db, () => {
    requireActiveAccount(db, reporterId);
    const content = findActiveContent(db, type, targetId);
    if (!content) throw new AdminError(404, "Контент уже удалён или недоступен.");
    const preview = Array.from(content.body).slice(0, 300).join("");
    return insertReport(db, reporterId, selectedReason, { type, id: targetId, preview });
  }));
}

/** @param {string} reporterId @param {{id: string, title: string, description: string}} event @param {unknown} reason @param {unknown} description */
export function addEventReport(reporterId, event, reason, description) {
  const selectedReason = validateReportReason(reason, eventReasons);
  const details = typeof description === "string" ? description.trim() : "";
  if (!details || details.length > eventReportDescriptionLimit) {
    throw new AdminError(400, `Опишите жалобу. Максимум ${eventReportDescriptionLimit} символов.`);
  }
  return withAccountDatabase((db) => accountTransaction(db, () => {
    requireActiveAccount(db, reporterId);
    return insertReport(db, reporterId, selectedReason, {
      type: "event", id: event.id, title: event.title, preview: event.description, description: details,
    });
  }));
}

/** @param {string} actorId */
export function getCommunityStats(actorId) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    assertActiveAdmin(db, actorId);
    const now = Date.now();
    const recent = db.prepare("SELECT created_at FROM accounts WHERE created_at BETWEEN ? AND ?").all(now - 7 * dayMs, now);
    const registrations = Array.from({ length: 7 }, (_, index) => ({ date: calendarDate.format(now - (6 - index) * dayMs), count: 0 }));
    const days = new Map(registrations.map((entry) => [entry.date, entry]));
    for (const { created_at } of recent) {
      const entry = days.get(calendarDate.format(created_at));
      if (entry) entry.count += 1;
    }
    return {
      totalUsers: db.prepare("SELECT COUNT(*) AS size FROM accounts").get().size,
      newUsers: registrations.reduce((total, entry) => total + entry.count, 0),
      totalPosts: db.prepare("SELECT COUNT(*) AS size FROM community_posts WHERE deleted_at IS NULL").get().size,
      pendingReports: db.prepare("SELECT COUNT(*) AS size FROM community_reports WHERE status = 'new'").get().size,
      registrations,
    };
  }, { readOnly: true }));
}

/** @param {string} actorId @param {string | null} status @param {number} requestedPage */
export function listCommunityReports(actorId, status, requestedPage) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    assertActiveAdmin(db, actorId);
    if (status && !reportStatuses.has(status)) throw new AdminError(400, "Неизвестный статус жалобы.");
    const filter = status ? "WHERE r.status = ?" : "";
    const args = status ? [status] : [];
    const count = db.prepare(`SELECT COUNT(*) AS size FROM community_reports r ${filter}`).get(...args).size;
    const page = getPage(requestedPage, count, adminPageSize);
    const items = db.prepare(`
      SELECT r.id, r.reason, r.status, r.preview, r.description, r.created_at AS createdAt,
        CASE WHEN r.event_id IS NOT NULL THEN 'event' WHEN r.post_id IS NOT NULL THEN 'post' ELSE 'comment' END AS targetType,
        COALESCE(r.event_id, r.post_id, r.comment_id) AS targetId,
        r.event_title AS targetTitle,
        (COALESCE(p.deleted_at, c.deleted_at) IS NOT NULL) AS contentDeleted,
        author.id AS authorId, author.name AS authorName, author.is_blocked AS authorBlocked, reporter.name AS reporterName
      FROM community_reports r
      LEFT JOIN community_posts p ON p.id = r.post_id
      LEFT JOIN community_comments c ON c.id = r.comment_id
      LEFT JOIN accounts author ON author.id = COALESCE(p.author_id, c.author_id)
      JOIN accounts reporter ON reporter.id = r.reporter_id
      ${filter} ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?
    `).all(...args, adminPageSize, (page.page - 1) * adminPageSize);
    return { ...page, items: items.map((item) => ({ ...item, authorBlocked: Boolean(item.authorBlocked), contentDeleted: Boolean(item.contentDeleted) })) };
  }, { readOnly: true }));
}

/** @param {string} actorId @param {number} requestedPage */
export function listModeratableContent(actorId, requestedPage) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    assertActiveAdmin(db, actorId);
    const count = db.prepare(`
      SELECT (SELECT COUNT(*) FROM community_posts WHERE deleted_at IS NULL)
        + (SELECT COUNT(*) FROM community_comments WHERE deleted_at IS NULL) AS size
    `).get().size;
    const page = getPage(requestedPage, count, adminPageSize);
    const items = db.prepare(`
      SELECT 'post' AS type, p.id AS id, p.body, p.created_at AS createdAt, a.name AS authorName
      FROM community_posts p JOIN accounts a ON a.id = p.author_id WHERE p.deleted_at IS NULL
      UNION ALL
      SELECT 'comment' AS type, c.id AS id, c.body, c.created_at AS createdAt, a.name AS authorName
      FROM community_comments c JOIN accounts a ON a.id = c.author_id WHERE c.deleted_at IS NULL
      ORDER BY createdAt DESC, id DESC LIMIT ? OFFSET ?
    `).all(adminPageSize, (page.page - 1) * adminPageSize);
    return { ...page, items };
  }, { readOnly: true }));
}

/** @param {Database} db @param {ContentType} type @param {string} id */
function removeContent(db, type, id) {
  if (!findActiveContent(db, type, id)) throw new AdminError(404, "Контент уже удалён или недоступен.");
  const now = Date.now();
  if (type === "comment") {
    db.prepare("UPDATE community_comments SET body = '', deleted_at = ? WHERE id = ?").run(now, id);
    db.prepare("UPDATE community_reports SET status = 'reviewed' WHERE status = 'new' AND comment_id = ?").run(id);
    return;
  }
  db.prepare("UPDATE community_posts SET body = '', deleted_at = ? WHERE id = ?").run(now, id);
  db.prepare("UPDATE community_comments SET body = '', deleted_at = ? WHERE post_id = ? AND deleted_at IS NULL").run(now, id);
  db.prepare(`
    UPDATE community_reports SET status = 'reviewed' WHERE status = 'new'
    AND (post_id = ? OR comment_id IN (SELECT id FROM community_comments WHERE post_id = ?))
  `).run(id, id);
}

/** @param {string} actorId @param {ContentType} type @param {string} id */
export function deleteCommunityContent(actorId, type, id) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    const actor = assertActiveAdmin(db, actorId);
    removeContent(db, type, id);
    writeAdminAudit(db, actor, "content_deleted", type, id);
  }));
}

/** @param {string} actorId @param {string} reportId @param {unknown} action @param {unknown} reason */
export function resolveCommunityReport(actorId, reportId, action, reason) {
  return withAccountDatabase((db) => accountTransaction(db, () => {
    const actor = assertActiveAdmin(db, actorId);
    const report = db.prepare(`
      SELECT r.post_id AS postId, r.comment_id AS commentId, r.event_id AS eventId, r.event_title AS eventTitle,
        r.status, COALESCE(p.author_id, c.author_id) AS authorId
      FROM community_reports r LEFT JOIN community_posts p ON p.id = r.post_id
      LEFT JOIN community_comments c ON c.id = r.comment_id WHERE r.id = ?
    `).get(reportId);
    if (!report) throw new AdminError(404, "Жалоба не найдена.");
    if (report.eventId && action !== "review" && action !== "reject") {
      throw new AdminError(400, "Жалобу на мероприятие можно отметить рассмотренной или отклонить.");
    }
    if (report.status !== "new") throw new AdminError(409, "Жалоба уже обработана.");
    if (action === "review" && report.eventId) {
      db.prepare("UPDATE community_reports SET status = 'reviewed' WHERE id = ?").run(reportId);
      writeAdminAudit(db, actor, "report_reviewed", "report", reportId, report.eventTitle);
    } else if (action === "delete_content") {
      const type = report.postId ? "post" : "comment";
      const targetId = report.postId ?? report.commentId;
      removeContent(db, type, targetId);
      writeAdminAudit(db, actor, "report_content_deleted", type, targetId, `Жалоба ${reportId}`);
    } else if (action === "reject") {
      db.prepare("UPDATE community_reports SET status = 'rejected' WHERE id = ?").run(reportId);
      writeAdminAudit(db, actor, "report_rejected", "report", reportId);
    } else if (action === "block_author") {
      updateAdminUserInTransaction(db, actor, report.authorId, { action: "block", reason });
      db.prepare("UPDATE community_reports SET status = 'reviewed' WHERE id = ?").run(reportId);
      writeAdminAudit(db, actor, "report_author_blocked", "report", reportId, `Автор ${report.authorId}`);
    } else {
      throw new AdminError(400, "Неизвестное действие.");
    }
  }));
}
