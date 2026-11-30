import type { Metadata } from "next";
import Link from "next/link";
import { listFeed } from "@/server/community-store.mjs";
import { getCurrentAccount } from "@/server/session";
import { FeedComposer, FeedPostCard } from "./feed-content";
import "./feed.css";

export const metadata: Metadata = { title: "Лента | Runway Models" };

function pageHref(page: number) {
  return page === 1 ? "/feed" : `/feed?page=${page}`;
}

export default async function FeedPage({ searchParams }: PageProps<"/feed">) {
  const [{ page }, account] = await Promise.all([searchParams, getCurrentAccount()]);
  const requestedPage = typeof page === "string" && /^[1-9]\d{0,8}$/.test(page) ? Number(page) : 1;
  const feed = listFeed(requestedPage);
  const viewer = account?.role ?? "guest";

  return (
    <main className="runway-page feed-page">
      <div className="feed-column">
        <header className="feed-header">
          <h1>Лента</h1>
          <p>Публикации и обсуждения сообщества Runway Models.</p>
        </header>

        {viewer === "guest" ? (
          <p className="feed-note">
            <Link href={{ pathname: "/login", query: { returnTo: "/feed" } }}>Войдите</Link>, чтобы публиковать посты и комментарии.
          </p>
        ) : feed.page === 1 ? (
          <section id="new-post" className="feed-panel" aria-label="Новая публикация">
            <FeedComposer />
          </section>
        ) : (
          <p className="feed-note"><Link href="/feed#new-post">Новая публикация</Link></p>
        )}

        <section aria-label="Публикации">
          {feed.items.length ? (
            <div className="feed-posts">
              {feed.items.map((post) => <FeedPostCard key={post.id} post={post} viewer={viewer} />)}
            </div>
          ) : <p className="feed-note feed-empty">Публикаций пока нет.</p>}
          {feed.totalPages > 1 && (
            <nav className="feed-pager" aria-label="Страницы ленты">
              {feed.page > 1 && <Link href={pageHref(feed.page - 1)}>Назад</Link>}
              <span>Страница {feed.page} из {feed.totalPages}</span>
              {feed.page < feed.totalPages && <Link href={pageHref(feed.page + 1)}>Далее</Link>}
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
