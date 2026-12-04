export const organizerSchema = `
  CREATE TABLE IF NOT EXISTS event_organizers (
    event_id TEXT PRIMARY KEY,
    organizer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
  ) STRICT;
  CREATE INDEX IF NOT EXISTS event_organizers_account ON event_organizers(organizer_id);
`;
