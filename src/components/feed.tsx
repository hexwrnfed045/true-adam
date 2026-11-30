"use client";

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, Skeleton, TextField } from "@mui/material";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { feedReportReasons } from "@/data/community-report-reasons";
import { ApiError, api, jsonRequest } from "@/lib/client-api";
import { formatTimestamp } from "./application-details";
import { useSession } from "./session-provider";
import "./feed.css";

type ContentKind = "post" | "comment";
type Content = { id: string; body: string; authorName: string; createdAt: string };
type Post = Content & { comments: Content[]; commentsCount: number };
type Page<T> = { items: T[]; page: number; totalPages: number; total: number };
type RequestState = { requestedPage: number; version: number; page?: Page<Post>; error?: string };

function feedHref(page: number) {
  return page === 1 ? "/feed/" : `/feed/?page=${page}`;
}

function feedLoginHref(page: number) {
  return `/login/?next=${encodeURIComponent(feedHref(page))}`;
}

function problemMessage(problem: unknown) {
  return problem instanceof Error ? problem.message : "Не удалось выполнить действие. Попробуйте ещё раз.";
}

function FeedError({ problem, loginHref }: { problem: unknown; loginHref: string }) {
  return (
    <Alert severity="error">
      {problemMessage(problem)}
      {problem instanceof ApiError && problem.status === 401 && <> <Link className="community-feed-link" href={loginHref}>Войти</Link></>}
    </Alert>
  );
}

function Composer({ postId, loginHref, onPosted }: { postId?: string; loginHref: string; onPosted: () => void }) {
  const sending = useRef(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);
  const limit = postId ? 1000 : 2000;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !body.trim()) return;
    sending.current = true;
    setPending(true);
    setError(null);
    setSuccess(false);
    try {
      const path = postId ? `/api/feed/${encodeURIComponent(postId)}/comments` : "/api/feed";
      await jsonRequest(path, "POST", { body: body.trim() });
      setBody("");
      setSuccess(true);
      onPosted();
    } catch (problem) {
      setError(problem);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <form className="community-feed-composer" method="post" onSubmit={submit} aria-busy={pending}>
      <TextField
        label={postId ? "Оставить комментарий" : "Новая публикация"}
        name="body"
        multiline
        minRows={postId ? 2 : 4}
        value={body}
        onChange={event => setBody(event.target.value)}
        helperText={`${body.length} / ${limit}`}
        slotProps={{ htmlInput: { maxLength: limit, readOnly: pending } }}
        required
      />
      {error != null && <FeedError problem={error} loginHref={loginHref} />}
      {success && <p className="community-feed-success" role="status">{postId ? "Комментарий опубликован." : "Публикация добавлена."}</p>}
      <Button type="submit" variant="contained" disabled={pending || !body.trim()}>
        {pending ? "Отправка…" : postId ? "Отправить" : "Опубликовать"}
      </Button>
    </form>
  );
}

function ContentActions({ content, kind, canDelete, loginHref, onRemoved }: {
  content: Content;
  kind: ContentKind;
  canDelete: boolean;
  loginHref: string;
  onRemoved: () => void;
}) {
  const menuId = useId();
  const titleId = useId();
  const sending = useRef(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [action, setAction] = useState<"report" | "delete" | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const post = kind === "post";
  const removing = action === "delete";
  const label = post ? "Действия с публикацией" : "Действия с комментарием";
  const removeLabel = post ? "Удалить публикацию" : "Удалить комментарий";

  function open(nextAction: "report" | "delete") {
    setAnchor(null);
    setReason("");
    setError(null);
    setAction(nextAction);
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !action || (!removing && !reason)) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      if (removing) {
        await jsonRequest("/api/admin/community", "PATCH", { type: kind, id: content.id, action: "delete" });
        onRemoved();
      } else {
        await jsonRequest("/api/reports", "POST", { targetType: kind, targetId: content.id, reason });
        setSent(true);
      }
      setAction(null);
    } catch (problem) {
      setError(problem);
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <div className="community-feed-menu">
      <IconButton
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={Boolean(anchor)}
        aria-controls={anchor ? menuId : undefined}
        onClick={event => setAnchor(event.currentTarget)}
      >⋯</IconButton>
      <Menu id={menuId} anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)} slotProps={{ list: { "aria-label": label } }}>
        <MenuItem onClick={() => open("report")} disabled={sent}>{sent ? "Жалоба отправлена" : "Пожаловаться"}</MenuItem>
        {canDelete && <MenuItem onClick={() => open("delete")} sx={{ color: "error.main" }}>{removeLabel}</MenuItem>}
      </Menu>
      {sent && <p className="community-feed-success" role="status">Жалоба отправлена.</p>}
      {action && (
        <Dialog open fullWidth maxWidth="xs" aria-labelledby={titleId} onClose={() => { if (!pending) setAction(null); }}>
          <form method="post" onSubmit={confirm} aria-busy={pending}>
            <DialogTitle id={titleId}>{removing ? `${removeLabel}?` : post ? "Жалоба на публикацию" : "Жалоба на комментарий"}</DialogTitle>
            <DialogContent className="community-feed-dialog-content">
              {removing ? (
                <p>{post ? "Публикация и её комментарии исчезнут из ленты." : "Комментарий исчезнет из ленты."}</p>
              ) : (
                <TextField select label="Причина жалобы" value={reason} onChange={event => setReason(event.target.value)} disabled={pending} required>
                  {feedReportReasons.map(({ value, label }) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
                </TextField>
              )}
              {error != null && <FeedError problem={error} loginHref={loginHref} />}
            </DialogContent>
            <DialogActions>
              <Button type="button" onClick={() => setAction(null)} disabled={pending}>Отмена</Button>
              <Button type="submit" variant="contained" color={removing ? "error" : "primary"} disabled={pending || (!removing && !reason)}>
                {pending ? "Отправка…" : removing ? "Удалить" : "Отправить жалобу"}
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </div>
  );
}

function PostCard({ post, signedIn, canDelete, loginHref, refresh }: {
  post: Post;
  signedIn: boolean;
  canDelete: boolean;
  loginHref: string;
  refresh: () => void;
}) {
  const commentRequest = useRef<AbortController>(null);
  const headingId = useId();
  const [page, setPage] = useState<Page<Content> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => commentRequest.current?.abort(), []);

  function refreshComments() {
    commentRequest.current?.abort();
    setPage(null);
    setError("");
    setLoading(false);
    refresh();
  }

  async function loadComments(number: number) {
    const controller = new AbortController();
    commentRequest.current?.abort();
    commentRequest.current = controller;
    setError("");
    setLoading(true);
    try {
      const result = await api<Page<Content>>(`/api/feed/${encodeURIComponent(post.id)}/comments?page=${number}`, { signal: controller.signal });
      if (!controller.signal.aborted) setPage(result);
    } catch (problem) {
      if (!controller.signal.aborted) setError(problemMessage(problem));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const comments = page?.items ?? post.comments;
  return (
    <article className="community-feed-panel community-post">
      <header className="community-feed-byline">
        <div><h2>{post.authorName}</h2><time dateTime={post.createdAt}>{formatTimestamp(post.createdAt)}</time></div>
        {signedIn && <ContentActions content={post} kind="post" canDelete={canDelete} loginHref={loginHref} onRemoved={refresh} />}
      </header>
      <p className="community-feed-body">{post.body}</p>
      <section className="community-feed-comments" aria-labelledby={headingId}>
        <h3 id={headingId}>Комментарии ({page?.total ?? post.commentsCount})</h3>
        {comments.length > 0 && (
          <ul>
            {comments.map(comment => (
              <li key={comment.id}>
                <div className="community-feed-byline">
                  <div><strong>{comment.authorName}</strong><time dateTime={comment.createdAt}>{formatTimestamp(comment.createdAt)}</time></div>
                  {signedIn && <ContentActions content={comment} kind="comment" canDelete={canDelete} loginHref={loginHref} onRemoved={refreshComments} />}
                </div>
                <p className="community-feed-body">{comment.body}</p>
              </li>
            ))}
          </ul>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {!page && post.commentsCount > post.comments.length && (
          <Button variant="outlined" disabled={loading} onClick={() => loadComments(1)}>
            {loading ? "Загрузка…" : "Показать все комментарии"}
          </Button>
        )}
        {page && page.totalPages > 1 && (
          <nav className="community-feed-pager" aria-label="Страницы комментариев" aria-busy={loading}>
            {page.page > 1 && <Button disabled={loading} onClick={() => loadComments(page.page - 1)}>Назад</Button>}
            <span aria-live="polite">Страница {page.page} из {page.totalPages}</span>
            {page.page < page.totalPages && <Button disabled={loading} onClick={() => loadComments(page.page + 1)}>Далее</Button>}
          </nav>
        )}
        {signedIn && <Composer postId={post.id} loginHref={loginHref} onPosted={refreshComments} />}
      </section>
    </article>
  );
}

export function CommunityFeed({ requestedPage }: { requestedPage: number }) {
  const { user, loading: checkingSession } = useSession();
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<RequestState | null>(null);
  const loginHref = feedLoginHref(requestedPage);

  useEffect(() => {
    const controller = new AbortController();
    api<Page<Post>>(`/api/feed?page=${requestedPage}`, { signal: controller.signal }).then(page => {
      if (!controller.signal.aborted) setResult({ requestedPage, version, page });
    }).catch(problem => {
      if (controller.signal.aborted) return;
      setResult(previous => ({
        requestedPage,
        version,
        page: previous?.requestedPage === requestedPage ? previous.page : undefined,
        error: problemMessage(problem),
      }));
    });
    return () => controller.abort();
  }, [requestedPage, version]);

  const refresh = () => setVersion(previous => previous + 1);
  const page = result?.requestedPage === requestedPage ? result.page : undefined;
  const currentPage = page?.page ?? requestedPage;
  const loading = result?.requestedPage !== requestedPage || result.version !== version;
  const error = loading ? undefined : result?.error;

  return (
    <div className="community-feed-column">
      {user && currentPage === 1 && (
        <section id="new-post" className="community-feed-panel" aria-label="Новая публикация"><Composer loginHref={loginHref} onPosted={refresh} /></section>
      )}
      {user && currentPage > 1 && <p><Link className="community-feed-link" href="/feed/#new-post">Новая публикация</Link></p>}
      {!user && !checkingSession && (
        <p className="community-feed-panel community-feed-note"><Link className="community-feed-link" href={loginHref}>Войдите</Link>, чтобы публиковать посты и комментарии.</p>
      )}

      <section className="community-feed-posts" aria-label="Публикации" aria-busy={loading}>
        {loading && !page && <Skeleton variant="rectangular" height={160} />}
        {error && <Alert severity="error" action={<Button size="small" onClick={refresh}>Повторить</Button>}>{error}</Alert>}
        {page?.items.map(post => <PostCard key={post.id} post={post} signedIn={Boolean(user)} canDelete={user?.role === "admin"} loginHref={loginHref} refresh={refresh} />)}
        {page && !page.items.length && <p className="community-feed-panel community-feed-note">Публикаций пока нет.</p>}
        {!!page && page.totalPages > 1 && (
          <nav className="community-feed-pager" aria-label="Страницы ленты">
            {page.page > 1 && <Link className="button button-light" href={feedHref(page.page - 1)}>Назад</Link>}
            <span>Страница {page.page} из {page.totalPages}</span>
            {page.page < page.totalPages && <Link className="button button-light" href={feedHref(page.page + 1)}>Далее</Link>}
          </nav>
        )}
      </section>
    </div>
  );
}
