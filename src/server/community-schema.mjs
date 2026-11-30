/** @param {import('node:sqlite').DatabaseSync} db @param {(db: import('node:sqlite').DatabaseSync, operation: () => void) => void} transaction */
export function migrateCommunitySchema(db, transaction) {
  if (db.prepare("PRAGMA user_version").get()?.user_version !== 2) return;
  transaction(db, () => {
    if (db.prepare("PRAGMA user_version").get()?.user_version !== 2) return;
    db.exec(`
      CREATE TABLE community_posts (
        id TEXT PRIMARY KEY,
        author_id TEXT NOT NULL REFERENCES accounts(id),
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        deleted_at INTEGER
      ) STRICT;
      CREATE INDEX community_posts_feed ON community_posts (created_at DESC, id DESC) WHERE deleted_at IS NULL;

      CREATE TABLE community_comments (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL REFERENCES community_posts(id),
        author_id TEXT NOT NULL REFERENCES accounts(id),
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        deleted_at INTEGER
      ) STRICT;
      CREATE INDEX community_comments_post ON community_comments (post_id, created_at, id);
      CREATE INDEX community_comments_content ON community_comments (created_at DESC, id DESC) WHERE deleted_at IS NULL;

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
  });
}
