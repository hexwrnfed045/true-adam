import { useEffect, useState } from "react";

export type DashboardStats = {
  totalUsers: number;
  newUsers: number;
  totalPosts: number;
  pendingReports: number;
  registrations: { date: string; count: number }[];
};

export type PageResult<T> = {
  items: T[];
  page: number;
  total: number;
  totalPages: number;
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  isBlocked: boolean;
  blockedReason: string | null;
  createdAt: number;
  avatarUrl: string | null;
};

export type ContentType = "post" | "comment";
export type ReportStatus = "new" | "reviewed" | "rejected";

export type Report = {
  id: string;
  targetType: ContentType | "event";
  targetId: string;
  targetTitle: string | null;
  reason: string;
  description: string | null;
  status: ReportStatus;
  preview: string;
  authorId: string | null;
  authorName: string | null;
  authorBlocked: boolean;
  reporterName: string;
  createdAt: number;
  contentDeleted: boolean;
};

export type Content = {
  id: string;
  type: ContentType;
  body: string;
  authorName: string;
  createdAt: number;
};

export type AuditRecord = {
  id: string | number;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  targetType: string;
  targetId: string;
  details: string | null;
  createdAt: number;
};

export type AdminAction = {
  path: string;
  method?: "PATCH" | "DELETE";
  action?: string;
  label: string;
  description: string;
  success: string;
  danger?: boolean;
  requiresReason?: boolean;
};

type Resource<T> = { data: T } | { error: string };

export async function adminRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...options, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.error === "string" ? body.error : "Запрос не выполнен. Попробуйте ещё раз.");
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export function useAdminResource<T>(path: string, revision: number) {
  const key = `${revision}:${path}`;
  const [result, setResult] = useState<{ key: string; resource: Resource<T> }>();

  useEffect(() => {
    const request = new AbortController();
    adminRequest<T>(path, { signal: request.signal })
      .then((data) => {
        if (!request.signal.aborted) setResult({ key, resource: { data } });
      })
      .catch((error: unknown) => {
        if (!request.signal.aborted) {
          setResult({ key, resource: { error: error instanceof Error ? error.message : "Не удалось загрузить данные." } });
        }
      });
    return () => request.abort();
  }, [key, path]);

  return result?.key === key ? result.resource : null;
}

export function adminListPath(name: string, page: number, filters: Record<string, string> = {}) {
  const query = new URLSearchParams({ page: String(page) });
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value);
  }
  return `/api/admin/${name}?${query}`;
}
