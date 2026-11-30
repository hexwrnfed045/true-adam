import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  findSessionAccount,
  insertAccount,
  insertSession,
  withAccountDatabase,
} from "../src/server/account-store.mjs";
import {
  listAdminAudit,
  listAdminUsers,
  updateAdminUser,
} from "../src/server/admin-account-store.mjs";
import { addComment, addPost, addReport, listCommunityReports } from "../src/server/community-store.mjs";

const cliPath = fileURLToPath(new URL("../src/server/grant-admin.mjs", import.meta.url));

function temporaryData(t) {
  const previous = process.env.RUNWAY_DATA_DIR;
  const directory = mkdtempSync(join(tmpdir(), "runway-admin-test-"));
  process.env.RUNWAY_DATA_DIR = directory;
  t.after(() => {
    if (previous === undefined) delete process.env.RUNWAY_DATA_DIR;
    else process.env.RUNWAY_DATA_DIR = previous;
    for (const file of readdirSync(directory)) unlinkSync(join(directory, file));
    rmdirSync(directory);
  });
  return directory;
}

function addAccount(id, name = id) {
  assert.equal(insertAccount({
    id,
    name,
    email: `${id}@example.com`,
    passwordHash: "unused-test-hash",
    roles: [{ id: "viewer", status: "active" }],
  }), true);
}

function createSession(accountId, tokenHash) {
  return insertSession(tokenHash, accountId, Date.now() + 60_000, null);
}

function grant(email) {
  return execFileSync(process.execPath, [cliPath, email], { encoding: "utf8" });
}

test("the migration preserves existing accounts, professional roles and sessions", (t) => {
  const directory = temporaryData(t);
  const db = new DatabaseSync(join(directory, "accounts.sqlite"));
  try {
    db.exec(`
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
      );
      CREATE TABLE account_roles (
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        role_id TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN ('active', 'pending')),
        PRIMARY KEY (account_id, role_id)
      );
      CREATE TABLE account_sessions (
        token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
      INSERT INTO accounts VALUES ('legacy', 'Имя', 'legacy@example.com', 'hash', 'Профиль', 1000);
      INSERT INTO account_roles VALUES ('legacy', 'model', 'active');
      PRAGMA user_version = 1;
    `);
    db.prepare("INSERT INTO account_sessions VALUES ('legacy-session', 'legacy', ?)").run(Date.now() + 60_000);
  } finally {
    db.close();
  }

  assert.deepEqual(findSessionAccount("legacy-session"), {
    id: "legacy",
    name: "Имя",
    email: "legacy@example.com",
    bio: "Профиль",
    role: "user",
    roles: [{ id: "model", status: "active" }],
  });
  assert.match(grant("Legacy@Example.com"), /Роль администратора выдана/);
  assert.equal(findSessionAccount("legacy-session").role, "admin");
  assert.equal(listAdminUsers("legacy").items[0].isBlocked, false);
  assert.equal(listAdminUsers("legacy").items[0].blockedReason, null);
  assert.match(grant("legacy@example.com"), /уже администратор/);
  const { items } = listAdminAudit("legacy");
  assert.equal(items.length, 1);
  assert.equal(items[0].actorId, null);
  assert.match(items[0].actorName, /^Терминал \(/);
  assert.equal(items[0].action, "grant_admin");
});

test("a normal account cannot access admin data or change roles", (t) => {
  temporaryData(t);
  addAccount("viewer");
  addAccount("owner");
  grant("owner@example.com");

  assert.throws(() => listAdminUsers("viewer"), { status: 403 });
  assert.throws(() => listAdminAudit("viewer"), { status: 403 });
  assert.throws(() => updateAdminUser("viewer", "viewer", { action: "grant" }), { status: 403 });
  assert.throws(() => updateAdminUser("viewer", "owner", { action: "block", reason: "Тест" }), { status: 403 });
  assert.equal(listAdminAudit("owner").total, 1);
});

test("the event report migration preserves post and comment reports", (t) => {
  temporaryData(t);
  addAccount("owner");
  addAccount("viewer");
  grant("owner@example.com");
  const postId = addPost("owner", "Исходная публикация");
  const commentId = addComment("owner", postId, "Исходный комментарий");

  withAccountDatabase((db) => {
    db.exec(`
      DROP TABLE community_reports;
      CREATE TABLE community_reports (
        id TEXT PRIMARY KEY,
        post_id TEXT REFERENCES community_posts(id),
        comment_id TEXT REFERENCES community_comments(id),
        reporter_id TEXT NOT NULL REFERENCES accounts(id),
        reason TEXT NOT NULL CHECK (reason IN ('spam', 'abuse', 'inappropriate', 'other')),
        status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'rejected')),
        preview TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        CHECK ((post_id IS NULL) <> (comment_id IS NULL)),
        UNIQUE (reporter_id, post_id),
        UNIQUE (reporter_id, comment_id)
      ) STRICT;
      CREATE INDEX community_reports_recent ON community_reports (created_at DESC, id DESC);
      CREATE INDEX community_reports_status ON community_reports (status, created_at DESC, id DESC);
      CREATE INDEX community_reports_post ON community_reports (post_id) WHERE status = 'new';
      CREATE INDEX community_reports_comment ON community_reports (comment_id) WHERE status = 'new';
      PRAGMA user_version = 3;
    `);
    const insert = db.prepare("INSERT INTO community_reports VALUES (?, ?, ?, 'viewer', 'spam', ?, ?, ?)");
    insert.run("legacy-post", postId, null, "new", "Исходная публикация", 1000);
    insert.run("legacy-comment", null, commentId, "rejected", "Исходный комментарий", 1001);
  });

  const reports = listCommunityReports("owner", null, 1).items;
  assert.deepEqual(reports.map(({ id, targetId, targetType, status, preview }) => ({ id, targetId, targetType, status, preview })), [
    { id: "legacy-comment", targetId: commentId, targetType: "comment", status: "rejected", preview: "Исходный комментарий" },
    { id: "legacy-post", targetId: postId, targetType: "post", status: "new", preview: "Исходная публикация" },
  ]);
  assert.throws(() => addReport("viewer", "post", postId, "other"), { status: 409 });
  assert.throws(() => addReport("viewer", "comment", commentId, "other"), { status: 409 });
});

test("adding report descriptions preserves earlier event complaints", (t) => {
  temporaryData(t);
  addAccount("owner");
  addAccount("viewer");
  grant("owner@example.com");

  withAccountDatabase((db) => db.exec(`
    INSERT INTO community_reports (id, event_id, event_title, reporter_id, reason, status, preview, created_at)
    VALUES ('legacy-event', 'runway-new-faces', 'Новые лица', 'viewer', 'spam', 'reviewed', 'Описание события', 1000);
    CREATE TABLE old_reports AS
      SELECT id, post_id, comment_id, event_id, event_title, reporter_id, reason, status, preview, created_at
      FROM community_reports;
    DROP TABLE community_reports;
    ALTER TABLE old_reports RENAME TO community_reports;
    PRAGMA user_version = 4;
  `));

  const { items } = listCommunityReports("owner", "reviewed", 1);
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    id: "legacy-event", targetType: "event", targetId: "runway-new-faces", targetTitle: "Новые лица",
    reason: "spam", status: "reviewed", preview: "Описание события", description: null, createdAt: 1000,
    authorId: null, authorName: null, authorBlocked: false, reporterName: "viewer", contentDeleted: false,
  });
});

test("blocking denies new sessions and revokes existing sessions permanently", (t) => {
  temporaryData(t);
  addAccount("owner");
  addAccount("model", "АЛИЯ МОДЕЛЬ");
  grant("owner@example.com");
  assert.deepEqual(createSession("model", "old-token"), { status: "started" });
  assert.equal(findSessionAccount("old-token").id, "model");

  assert.throws(() => updateAdminUser("owner", "model", { action: "block", reason: " " }), { status: 400 });
  assert.equal(updateAdminUser("owner", "model", { action: "block", reason: "  Спам  " }), true);
  assert.deepEqual(createSession("model", "blocked-token"), { status: "blocked", reason: "Спам" });
  assert.equal(findSessionAccount("old-token"), null);
  assert.equal(findSessionAccount("blocked-token"), null);
  const { items, ...pagination } = listAdminUsers("owner", {
    search: "алия", status: "blocked", role: "user", page: 99,
  });
  assert.deepEqual(pagination, { page: 1, totalPages: 1, total: 1 });
  assert.equal(items.length, 1);
  const { createdAt, ...account } = items[0];
  assert(Number.isSafeInteger(createdAt));
  assert.deepEqual(account, {
    id: "model", name: "АЛИЯ МОДЕЛЬ", email: "model@example.com", role: "user",
    isBlocked: true, blockedReason: "Спам",
  });

  assert.equal(updateAdminUser("owner", "model", { action: "unblock" }), true);
  assert.equal(findSessionAccount("old-token"), null);
  assert.deepEqual(createSession("model", "new-token"), { status: "started" });
  assert.equal(findSessionAccount("new-token").id, "model");
  assert.deepEqual(listAdminAudit("owner").items.map(({ action }) => action), [
    "unblock_user", "block_user", "grant_admin",
  ]);
});

test("admins cannot demote themselves or remove the last active admin by blocking", (t) => {
  temporaryData(t);
  addAccount("owner");
  addAccount("second");
  grant("owner@example.com");
  assert.throws(() => updateAdminUser("owner", "owner", { action: "revoke" }), { status: 409 });
  assert.throws(() => updateAdminUser("owner", "owner", { action: "block", reason: "Тест" }), { status: 409 });
  assert.throws(() => withAccountDatabase((db) => db.prepare("DELETE FROM accounts WHERE id = 'owner'").run()),
    /Cannot delete the last active administrator/);

  assert.equal(updateAdminUser("owner", "second", { action: "grant" }), true);
  assert.deepEqual(createSession("second", "issued-token"), { status: "started" });
  assert.equal(findSessionAccount("issued-token").role, "admin");
  assert.equal(updateAdminUser("owner", "second", { action: "revoke" }), true);
  assert.equal(findSessionAccount("issued-token").role, "user");
  assert.throws(() => listAdminUsers("second"), { status: 403 });
});
