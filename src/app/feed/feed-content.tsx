"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

type Viewer = "guest" | "user" | "admin";
type ContentKind = "post" | "comment";
type Content = { id: string; body: string; authorName: string; createdAt: number };
type Post = Content & { comments: Content[]; commentsCount: number };
type CommentPage = { items: Content[]; page: number; totalPages: number };

const reasons = [
  { value: "spam", label: "Спам" },
  { value: "abuse", label: "Оскорбления или травля" },
  { value: "inappropriate", label: "Неприемлемый контент" },
  { value: "other", label: "Другое" },
];
const dateFormat = new Intl.DateTimeFormat("ru-RU", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Qyzylorda",
});

async function requestJson<T>(
  path: string,
  method: "GET" | "POST" | "DELETE",
  fields?: Record<string, string>,
  signal?: AbortSignal,
) {
  const response = await fetch(path, {
    method,
    cache: "no-store",
    headers: fields ? { "Content-Type": "application/json" } : undefined,
    body: fields ? JSON.stringify(fields) : undefined,
    signal,
  });
  const result: (T & { error?: string }) | null = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    throw new Error(result?.error ?? "Не удалось выполнить действие. Попробуйте ещё раз.");
  }
  return result;
}

function errorMessage(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : "Не удалось выполнить действие. Попробуйте ещё раз.";
}

function ContentDate({ value }: { value: number }) {
  return <time dateTime={new Date(value).toISOString()}>{dateFormat.format(value)}</time>;
}

function Composer(props: { kind: "post" } | { kind: "comment"; postId: string; onPosted: () => void }) {
  const router = useRouter();
  const fieldId = useId();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const isComment = props.kind === "comment";
  const maxLength = isComment ? 1000 : 2000;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = body.trim();
    if (!text || sending) return;

    setError("");
    setMessage("");
    setSending(true);
    try {
      const path = props.kind === "comment" ? `/api/feed/${encodeURIComponent(props.postId)}/comments` : "/api/feed";
      await requestJson(path, "POST", { body: text });
      setBody("");
      setMessage(isComment ? "Комментарий опубликован." : "Публикация добавлена.");
      if (props.kind === "comment") props.onPosted();
      router.refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="feed-composer" onSubmit={submit}>
      <label htmlFor={fieldId}>{isComment ? "Оставить комментарий" : "Новая публикация"}</label>
      <textarea
        id={fieldId}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={isComment ? 2 : 4}
        maxLength={maxLength}
        readOnly={sending}
        required
      />
      <div className="feed-composer-footer">
        <button className="feed-button feed-primary" type="submit" disabled={sending || !body.trim()}>
          {sending ? "Отправка…" : isComment ? "Отправить" : "Опубликовать"}
        </button>
        <span className="feed-length">{body.length} / {maxLength}</span>
      </div>
      {error && <p className="feed-error" role="alert">{error}</p>}
      {message && <p className="feed-success" role="status">{message}</p>}
    </form>
  );
}

export function FeedComposer() {
  return <Composer kind="post" />;
}

function ContentActions({ kind, id, viewer, onRemoved }: {
  kind: ContentKind;
  id: string;
  viewer: Viewer;
  onRemoved?: () => void;
}) {
  const router = useRouter();
  const details = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const reasonId = useId();
  const [mode, setMode] = useState<"report" | "remove" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const post = kind === "post";

  useEffect(() => {
    if (mode && !dialog.current?.open) dialog.current?.showModal();
  }, [mode]);

  function openDialog(nextMode: "report" | "remove") {
    details.current?.removeAttribute("open");
    setError("");
    setReason("");
    setMessage("");
    setMode(nextMode);
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || busy) return;
    setError("");
    setBusy(true);
    try {
      if (mode === "remove") {
        await requestJson(`/api/admin/content/${kind}/${encodeURIComponent(id)}`, "DELETE");
        onRemoved?.();
        router.refresh();
      } else {
        await requestJson("/api/reports", "POST", { targetType: kind, targetId: id, reason });
        setMessage("Жалоба отправлена.");
      }
      dialog.current?.close();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (viewer === "guest") return null;

  return (
    <div className="feed-actions">
      <details
        ref={details}
        className="feed-action-menu"
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !event.currentTarget.open) return;
          event.currentTarget.open = false;
          trigger.current?.focus();
        }}
      >
        <summary ref={trigger} aria-label={post ? "Действия с публикацией" : "Действия с комментарием"}>⋯</summary>
        <div className="feed-action-list">
          <button type="button" onClick={() => openDialog("report")}>Пожаловаться</button>
          {viewer === "admin" && (
            <button type="button" className="feed-danger-text" onClick={() => openDialog("remove")}>
              {post ? "Удалить публикацию" : "Удалить комментарий"}
            </button>
          )}
        </div>
      </details>
      {message && <p className="feed-success feed-action-message" role="status">{message}</p>}
      {mode && (
        <dialog
          ref={dialog}
          className="feed-dialog"
          aria-labelledby={headingId}
          onCancel={(event) => { if (busy) event.preventDefault(); }}
          onClose={() => { setMode(null); trigger.current?.focus(); }}
        >
          <form onSubmit={confirm}>
            {mode === "report" ? (
              <>
                <h2 id={headingId}>{post ? "Жалоба на публикацию" : "Жалоба на комментарий"}</h2>
                <label htmlFor={reasonId}>Причина жалобы</label>
                <select id={reasonId} value={reason} onChange={(event) => setReason(event.target.value)} disabled={busy} required>
                  <option value="" disabled>Выберите причину</option>
                  {reasons.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              </>
            ) : (
              <>
                <h2 id={headingId}>{post ? "Удалить публикацию?" : "Удалить комментарий?"}</h2>
                <p>{post ? "Публикация и её комментарии исчезнут из ленты." : "Комментарий исчезнет из ленты."}</p>
              </>
            )}
            {error && <p className="feed-error" role="alert">{error}</p>}
            <div className="feed-dialog-buttons">
              <button className="feed-button" type="button" disabled={busy} onClick={() => dialog.current?.close()}>Отмена</button>
              <button
                className={`feed-button ${mode === "remove" ? "feed-danger" : "feed-primary"}`}
                type="submit"
                disabled={busy || (mode === "report" && !reason)}
              >
                {busy ? "Отправка…" : mode === "remove" ? "Удалить" : "Отправить жалобу"}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}

export function FeedPostCard({ post, viewer }: { post: Post; viewer: Viewer }) {
  const commentsHeadingId = useId();
  const commentsRequest = useRef<AbortController>(null);
  const [comments, setComments] = useState<CommentPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function resetComments() {
    commentsRequest.current?.abort();
    setComments(null);
    setError("");
    setLoading(false);
  }

  async function loadComments(page: number) {
    const controller = new AbortController();
    commentsRequest.current?.abort();
    commentsRequest.current = controller;
    setLoading(true);
    setError("");
    try {
      const path = `/api/feed/${encodeURIComponent(post.id)}/comments?page=${page}`;
      const loaded = await requestJson<CommentPage>(path, "GET", undefined, controller.signal);
      if (!controller.signal.aborted) setComments(loaded);
    } catch (error) {
      if (!controller.signal.aborted) setError(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const visibleComments = comments?.items ?? post.comments;
  return (
    <article className="feed-panel feed-post">
      <div className="feed-content-header">
        <div>
          <h2>{post.authorName}</h2>
          <ContentDate value={post.createdAt} />
        </div>
        <ContentActions kind="post" id={post.id} viewer={viewer} />
      </div>
      <p className="feed-body">{post.body}</p>
      <section className="feed-comments" aria-labelledby={commentsHeadingId}>
        <h3 id={commentsHeadingId}>Комментарии <span>({post.commentsCount})</span></h3>
        {visibleComments.length > 0 && (
          <ul className="feed-comment-list">
            {visibleComments.map((comment) => (
              <li key={comment.id}>
                <div className="feed-content-header">
                  <div>
                    <p className="feed-comment-author">{comment.authorName}</p>
                    <ContentDate value={comment.createdAt} />
                  </div>
                  <ContentActions kind="comment" id={comment.id} viewer={viewer} onRemoved={resetComments} />
                </div>
                <p className="feed-body">{comment.body}</p>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="feed-error" role="alert">{error}</p>}
        {!comments && post.commentsCount > post.comments.length && (
          <button className="feed-button" type="button" disabled={loading} onClick={() => loadComments(1)}>
            {loading ? "Загрузка…" : "Показать все комментарии"}
          </button>
        )}
        {comments && comments.totalPages > 1 && (
          <nav className="feed-pager" aria-label="Страницы комментариев" aria-busy={loading}>
            {comments.page > 1 && (
              <button type="button" disabled={loading} onClick={() => loadComments(comments.page - 1)}>Назад</button>
            )}
            <span aria-live="polite">Страница {comments.page} из {comments.totalPages}</span>
            {comments.page < comments.totalPages && (
              <button type="button" disabled={loading} onClick={() => loadComments(comments.page + 1)}>Далее</button>
            )}
          </nav>
        )}
        {viewer !== "guest" && <Composer kind="comment" postId={post.id} onPosted={resetComments} />}
      </section>
    </article>
  );
}
