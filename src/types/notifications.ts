import type { ApplicationStatus } from "./api";

export type EventNoticeKind = "event_updated" | "event_canceled" | "event_archived";

export interface AccountNotification {
  id: number;
  kind: EventNoticeKind | "application_received" | "application_status";
  subject: string;
  eventId: string | null;
  status: ApplicationStatus | null;
  organizerOnly: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationCount {
  unreadCount: number;
  userId: string;
}

export interface NotificationPage extends NotificationCount {
  notifications: AccountNotification[];
  nextBefore: number | null;
}
