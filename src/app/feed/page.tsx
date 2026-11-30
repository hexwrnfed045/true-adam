import type { Metadata } from "next";
import { CommunityFeed } from "@/components/feed";

export const metadata: Metadata = { title: "Лента" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page } = await searchParams;
  const requestedPage = typeof page === "string" && /^[1-9]\d{0,8}$/.test(page) ? Number(page) : 1;

  return (
    <main id="main-content" className="page-shell community-feed">
      <header className="community-feed-heading">
        <h1>Лента</h1>
        <p>Публикации и обсуждения сообщества Runway Models.</p>
      </header>
      <CommunityFeed requestedPage={requestedPage} />
    </main>
  );
}
