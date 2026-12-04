// Install after the legacy users migration and organizer assignments table.
export const notificationSchema = `
  CREATE TABLE IF NOT EXISTS account_notifications (
    id INTEGER PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('application_received','application_status','event_updated','event_canceled','event_archived')),
    subject TEXT NOT NULL,
    event_id TEXT,
    status TEXT,
    organizer_only INTEGER NOT NULL DEFAULT 0 CHECK(organizer_only IN (0,1)),
    created_at TEXT NOT NULL,
    read_at TEXT
  ) STRICT;
  CREATE INDEX IF NOT EXISTS account_notifications_user ON account_notifications(user_id,id DESC);
  CREATE INDEX IF NOT EXISTS account_notifications_unread ON account_notifications(user_id,id DESC) WHERE read_at IS NULL;

  CREATE TRIGGER IF NOT EXISTS notify_organizer_on_application
  AFTER INSERT ON applications
  WHEN NEW.target_id IS NOT NULL AND NEW.type IN ('model','viewer')
  BEGIN
    INSERT INTO account_notifications(user_id,kind,subject,event_id,organizer_only,created_at)
    SELECT u.id,'application_received',NEW.title,NEW.target_id,1,NEW.created_at
    FROM event_organizers assignment JOIN users u ON u.id=assignment.organizer_id
    WHERE assignment.event_id=NEW.target_id AND u.role='organizer' AND u.is_blocked=0 AND u.id<>NEW.user_id;
  END;

  CREATE TRIGGER IF NOT EXISTS notify_applicant_on_application_status
  AFTER UPDATE OF status ON applications
  WHEN NEW.status<>OLD.status AND NEW.status IN ('reviewing','accepted','rejected','waiting')
  BEGIN
    INSERT INTO account_notifications(user_id,kind,subject,status,created_at)
    VALUES(NEW.user_id,'application_status',NEW.title,NEW.status,NEW.updated_at);
  END;
`;
