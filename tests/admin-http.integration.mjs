import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import test from "node:test";
import { programEventIds } from "../src/data/program-event-ids.mjs";
import { insertAccount, insertSession } from "../src/server/account-store.mjs";
import { grantAdminByEmail } from "../src/server/admin-account-store.mjs";
import { listFeed } from "../src/server/community-store.mjs";

async function freePort() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const { port } = listener.address();
  listener.close();
  await once(listener, "close");
  return port;
}

function createAccount(name) {
  const id = randomUUID();
  const email = `${id}@example.test`;
  insertAccount({ id, name, email, passwordHash: "fixture", roles: [{ id: "viewer", status: "active" }] });
  const token = randomBytes(32).toString("base64url");
  insertSession(createHash("sha256").update(token).digest("hex"), id, Date.now() + 600_000, null);
  return { id, email, headers: { Cookie: `runway_session=${token}` } };
}

test("production HTTP authorization and moderation", { timeout: 60_000 }, async (t) => {
  assert.ok(existsSync(".next/BUILD_ID"), "Run npm run build before npm run test:integration.");
  const dir = mkdtempSync(join(tmpdir(), "runway-http-test-"));
  const previousDir = process.env.RUNWAY_DATA_DIR;
  process.env.RUNWAY_DATA_DIR = dir;
  let server;
  t.after(async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
    if (previousDir === undefined) delete process.env.RUNWAY_DATA_DIR;
    else process.env.RUNWAY_DATA_DIR = previousDir;
    rmSync(dir, { force: true, recursive: true });
  });

  const admin = createAccount("Администратор");
  const author = createAccount("Автор");
  const reader = createAccount("Читатель");
  grantAdminByEmail(admin.email, "Тестовый терминал");

  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const nextCli = join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextCli, "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
  });
  let output = "";
  server.stdout.on("data", (bytes) => { output += bytes; });
  server.stderr.on("data", (bytes) => { output += bytes; });
  server.on("error", (error) => { output += error.message; });
  let startupProblem = "Next.js did not answer.";
  for (let attempt = 0; attempt < 80 && server.exitCode === null; attempt++) {
    try {
      const response = await fetch(`${base}/api/session`);
      await response.text();
      if (response.ok) { startupProblem = ""; break; }
      startupProblem = `HTTP ${response.status}`;
    } catch (error) {
      startupProblem = String(error.cause ?? error);
    }
    await pause(250);
  }
  assert.equal(startupProblem, "", `Could not reach the test server:\n${output}`);

  async function request(path, account, options = {}) {
    const { method = "GET", body } = options;
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { ...account?.headers, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const data = text && response.headers.get("content-type")?.includes("application/json") ? JSON.parse(text) : text;
    return { status: response.status, data };
  }

  async function expect(path, account, status, options) {
    const response = await request(path, account, options);
    assert.equal(response.status, status, `${options?.method ?? "GET"} ${path}: ${JSON.stringify(response.data).slice(0, 300)}\n${output}`);
    return response.data;
  }

  for (const account of [undefined, reader]) {
    for (const path of ["/admin", "/admin/other", "/api/admin", "/api/admin/stats", "/api/admin/users",
      "/api/admin/reports", "/api/admin/content", "/api/admin/audit", "/api/admin/unknown"]) {
      await expect(path, account, 403);
    }
    await expect(`/api/admin/users/${reader.id}`, account, 403, { method: "PATCH", body: { action: "grant" } });
    await expect("/api/admin/reports/example", account, 403, { method: "PATCH", body: { action: "reject" } });
    await expect("/api/admin/content/post/example", account, 403, { method: "DELETE" });
    await expect("/api/admin/users", account, 403, { method: "OPTIONS" });
  }
  assert.deepEqual(await expect("/api/session", reader, 200), { isAdmin: false });
  assert.deepEqual(await expect("/api/session", admin, 200), { isAdmin: true });
  assert.equal((await expect("/api/admin/stats", admin, 200)).totalUsers, 3);
  assert.equal((await expect("/api/admin/users?role=user&status=active&q=АВТОР", admin, 200)).items[0].id, author.id);
  await expect(`/api/admin/users/${admin.id}`, admin, 409, { method: "PATCH", body: { action: "revoke" } });
  await expect(`/api/admin/users/${admin.id}`, admin, 409, { method: "PATCH", body: { action: "block", reason: "Причина" } });
  await expect("/api/feed", undefined, 401, { method: "POST", body: { body: "Публикация гостя" } });

  const post = await expect("/api/feed", author, 201, { method: "POST", body: { body: "Первая публикация" } });
  const comment = await expect(`/api/feed/${post.id}/comments`, reader, 201, { method: "POST", body: { body: "Комментарий" } });
  const previewComment = listFeed(1).items[0].comments[0];
  assert.equal(previewComment.id, comment.id);
  assert.equal(Object.getPrototypeOf(previewComment), Object.prototype);
  const reportPost = { targetType: "post", targetId: post.id, reason: "spam" };
  const reportComment = { targetType: "comment", targetId: comment.id, reason: "abuse" };
  const report = await expect("/api/reports", reader, 201, { method: "POST", body: reportPost });
  await expect("/api/reports", reader, 409, { method: "POST", body: reportPost });
  const rejected = await expect("/api/reports", author, 201, { method: "POST", body: reportComment });
  assert.equal((await expect("/api/admin/stats", admin, 200)).pendingReports, 2);
  assert.equal((await expect("/api/admin/content", admin, 200)).total, 2);
  const reports = await expect("/api/admin/reports?status=new", admin, 200);
  assert.equal(reports.items.find((item) => item.id === report.id).preview, "Первая публикация");
  await expect(`/api/admin/reports/${rejected.id}`, admin, 200, { method: "PATCH", body: { action: "reject" } });
  await expect(`/api/admin/reports/${report.id}`, admin, 200, {
    method: "PATCH", body: { action: "block_author", reason: "Повторный спам" },
  });
  await expect("/api/feed", author, 401, { method: "POST", body: { body: "Заблокированный автор" } });
  const blocked = await expect("/api/admin/users?status=blocked", admin, 200);
  assert.equal(blocked.items[0].blockedReason, "Повторный спам");
  await expect(`/api/admin/content/post/${post.id}`, admin, 200, { method: "DELETE" });
  assert.equal((await expect("/api/feed", undefined, 200)).total, 0);
  await expect(`/api/feed/${post.id}/comments`, undefined, 404);
  assert.equal((await expect("/api/admin/reports?status=reviewed", admin, 200)).items[0].contentDeleted, true);
  assert.equal((await expect("/api/admin/reports?status=rejected", admin, 200)).items[0].id, rejected.id);

  const events = [
    [programEventIds.newFaces, "Новые лица"],
    [programEventIds.studioLines, "Studio Lines"],
    [programEventIds.lightStudy, "Свет в студии"],
  ];
  const description = "В описании указана другая площадка.\nНа месте организатор подтвердил изменение.";
  const reportEvent = (targetId, details = ` ${description} `, reason = "wrong_information") => ({
    method: "POST",
    body: { targetType: "event", targetId, reason, description: details, targetTitle: "Подмена" },
  });
  await expect("/api/reports", undefined, 401, reportEvent(programEventIds.newFaces));
  await expect("/api/reports", author, 401, reportEvent(programEventIds.newFaces));
  await expect("/api/reports", reader, 404, reportEvent("unknown-event"));
  await expect("/api/reports", reader, 400, { method: "POST", body: { targetType: "event", targetId: programEventIds.newFaces, reason: "other" } });
  await expect("/api/reports", reader, 400, reportEvent(programEventIds.newFaces, " \n "));
  await expect("/api/reports", reader, 400, reportEvent(programEventIds.newFaces, "я".repeat(2001)));
  await expect("/api/reports", reader, 400, reportEvent(programEventIds.newFaces, description, "invented_reason"));
  for (const [targetId] of events) await expect("/api/reports", reader, 201, reportEvent(targetId));
  await expect("/api/reports", reader, 409, reportEvent(programEventIds.newFaces));

  const eventReports = await expect("/api/admin/reports?status=new", admin, 200);
  assert.equal(eventReports.total, events.length);
  assert.equal((await expect("/api/admin/stats", admin, 200)).pendingReports, events.length);
  assert.equal((await expect("/api/admin/reports", admin, 200)).total, events.length + 2);
  for (const [targetId, title] of events) {
    const item = eventReports.items.find((entry) => entry.targetId === targetId);
    assert.equal(item.targetType, "event");
    assert.equal(item.targetTitle, title);
    assert.equal(item.reason, "wrong_information");
    assert.equal(item.description, description);
    assert.ok(item.preview);
    assert.equal(item.authorName, null);
    assert.equal(item.contentDeleted, false);
  }
  const castingReport = eventReports.items.find((item) => item.targetId === programEventIds.newFaces);
  const showReport = eventReports.items.find((item) => item.targetId === programEventIds.studioLines);
  const castingReportPath = `/api/admin/reports/${castingReport.id}`;
  await expect(castingReportPath, reader, 403, { method: "PATCH", body: { action: "review" } });
  await expect(castingReportPath, admin, 400, { method: "PATCH", body: { action: "delete_content" } });
  await expect(castingReportPath, admin, 400, { method: "PATCH", body: { action: "block_author", reason: "Причина" } });
  await expect(castingReportPath, admin, 200, { method: "PATCH", body: { action: "review" } });
  await expect(castingReportPath, admin, 409, { method: "PATCH", body: { action: "review" } });
  await expect(`/api/admin/reports/${showReport.id}`, admin, 200, { method: "PATCH", body: { action: "reject" } });
  assert.ok((await expect("/api/admin/reports?status=reviewed", admin, 200)).items.some((item) => item.id === castingReport.id));
  assert.equal((await expect("/api/admin/stats", admin, 200)).pendingReports, 1);
  await expect(`/events/${programEventIds.newFaces}`, undefined, 200);

  const audit = await expect("/api/admin/audit", admin, 200);
  for (const action of ["grant_admin", "report_rejected", "block_user", "report_author_blocked", "content_deleted", "report_reviewed"]) {
    assert.ok(audit.items.some((entry) => entry.action === action), action);
  }
});
