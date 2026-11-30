/** @param {import('node:sqlite').DatabaseSync} db @param {(db: import('node:sqlite').DatabaseSync, operation: () => void) => void} transaction */
export function migrateCommunitySchema(db, transaction) {
  const version = db.prepare("PRAGMA user_version").get()?.user_version;
  if (version !== 2 && version !== 3 && version !== 4) return;
  transaction(db, () => {
    const current = db.prepare("PRAGMA user_version").get()?.user_version;
    if (current === 2) {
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
      `);
    } else if (current === 3 || current === 4) {
      db.exec("ALTER TABLE community_reports RENAME TO community_reports_previous");
    } else {
      return;
    }

    db.exec(`
      CREATE TABLE community_reports (
        id TEXT PRIMARY KEY,
        post_id TEXT REFERENCES community_posts(id),
        comment_id TEXT REFERENCES community_comments(id),
        event_id TEXT,
        event_title TEXT,
        reporter_id TEXT NOT NULL REFERENCES accounts(id),
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'rejected')),
        preview TEXT NOT NULL,
        description TEXT,
        created_at INTEGER NOT NULL,
        CHECK ((post_id IS NOT NULL) + (comment_id IS NOT NULL) + (event_id IS NOT NULL) = 1),
        CHECK ((event_id IS NULL) = (event_title IS NULL)),
        CHECK (
          (description IS NULL AND reason IN ('spam', 'abuse', 'inappropriate', 'other'))
          OR (event_id IS NOT NULL AND description IS NOT NULL
            AND reason IN ('wrong_information', 'fraud', 'unsafe_conditions', 'inappropriate_conduct', 'other'))
        ),
        UNIQUE (reporter_id, post_id),
        UNIQUE (reporter_id, comment_id),
        UNIQUE (reporter_id, event_id)
      ) STRICT;
    `);
    if (current === 3 || current === 4) {
      const eventColumns = current === 4 ? "event_id, event_title" : "NULL, NULL";
      db.exec(`
        INSERT INTO community_reports (id, post_id, comment_id, event_id, event_title, reporter_id, reason, status, preview, created_at)
        SELECT id, post_id, comment_id, ${eventColumns}, reporter_id, reason, status, preview, created_at
        FROM community_reports_previous;
        DROP TABLE community_reports_previous;
      `);
    }
    db.exec(`
      CREATE INDEX community_reports_recent ON community_reports (created_at DESC, id DESC);
      CREATE INDEX community_reports_status ON community_reports (status, created_at DESC, id DESC);
      CREATE INDEX community_reports_post ON community_reports (post_id) WHERE status = 'new';
      CREATE INDEX community_reports_comment ON community_reports (comment_id) WHERE status = 'new';
      PRAGMA user_version = 5;
    `);
  });
}
