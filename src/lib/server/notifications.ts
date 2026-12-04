import type { AccountNotification, EventNoticeKind, NotificationCount, NotificationPage } from "@/types/notifications";
import { database } from "./db";

const pageSize = 30;
const visibleToUser = `n.user_id=? AND (
  n.organizer_only=0 OR EXISTS (
    SELECT 1 FROM event_organizers assignment JOIN users organizer ON organizer.id=assignment.organizer_id
    WHERE assignment.event_id=n.event_id AND organizer.id=n.user_id
      AND organizer.role='organizer' AND organizer.is_blocked=0
  )
)`;

export function notificationCount(userId: string): NotificationCount {
  const { unreadCount } = database().prepare(`
    SELECT COUNT(*) AS unreadCount FROM account_notifications n WHERE ${visibleToUser} AND n.read_at IS NULL
  `).get(userId) as { unreadCount: number };
  return { userId, unreadCount };
}

export function listNotifications(userId: string, before: number | null): NotificationPage {
  type NotificationRow = Omit<AccountNotification, "organizerOnly"> & { organizerOnly: 0 | 1 };
  const rows = database().prepare(`
    SELECT id,kind,subject,event_id AS eventId,status,organizer_only AS organizerOnly,
      created_at AS createdAt,read_at AS readAt
    FROM account_notifications n
    WHERE ${visibleToUser} AND (? IS NULL OR n.id<?)
    ORDER BY n.id DESC LIMIT ?
  `).all(userId, before, before, pageSize + 1) as unknown as NotificationRow[];
  const notifications = rows.slice(0, pageSize).map(row => ({ ...row, organizerOnly: row.organizerOnly === 1 }));
  const nextBefore = rows.length > pageSize ? notifications.at(-1)!.id : null;
  return { ...notificationCount(userId), notifications, nextBefore };
}

export function markNotificationsRead(userId: string, id: number | "all"): NotificationCount {
  const itemId = id === "all" ? null : id;
  database().prepare(`
    UPDATE account_notifications AS n SET read_at=?
    WHERE ${visibleToUser} AND n.read_at IS NULL AND (? IS NULL OR n.id=?)
  `).run(new Date().toISOString(), userId, itemId, itemId);
  return notificationCount(userId);
}

// Called inside the program update transaction, so failed saves never send notices.
export function notifyEventChange(eventId: string, title: string, kind: EventNoticeKind, at: string) {
  database().prepare(`
    INSERT INTO account_notifications(user_id,kind,subject,event_id,organizer_only,created_at)
    SELECT recipient.user_id,?,?,?,MIN(recipient.organizer_only),?
    FROM (
      SELECT user_id,0 AS organizer_only FROM applications
      WHERE target_id=? AND type IN ('model','viewer') AND status IN ('submitted','reviewing','accepted','waiting')
      UNION ALL
      SELECT assignment.organizer_id,1 FROM event_organizers assignment JOIN users organizer ON organizer.id=assignment.organizer_id
      WHERE assignment.event_id=? AND organizer.role='organizer' AND organizer.is_blocked=0
    ) AS recipient
    JOIN users u ON u.id=recipient.user_id AND u.is_blocked=0
    GROUP BY recipient.user_id
  `).run(kind, title, eventId, at, eventId, eventId);
}
