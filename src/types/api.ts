export type UserRole = "viewer" | "model" | "organizer" | "brand" | "agent" | "moderator" | "admin";
export interface ProfileFields {
  phone: string;
  birthDate: string;
  height: number | null;
  chest: number | null;
  waist: number | null;
  hips: number | null;
  experience: string;
}
export interface User extends Partial<ProfileFields> {
  id: string;
  name: string;
  email: string;
  city: string;
  role: UserRole;
  createdAt: string;
  isBlocked: boolean;
  blockedReason: string | null;
}
export type ApplicationType = "model" | "viewer" | "course" | "collaboration";
export type ApplicationStatus = "submitted" | "reviewing" | "accepted" | "rejected" | "withdrawn" | "waiting";
export interface Photo { id: string; url: string; name: string; size: number; type: string; }
export interface ApplicationHistoryEntry { status: ApplicationStatus; at: string; note: string; }
export interface Application {
  id: string; reference: string; userId: string; type: ApplicationType; title: string;
  targetId: string | null; modelId: string | null; status: ApplicationStatus;
  name: string; email: string; phone: string; city: string; height: number | null; age: number | null;
  measurements: string; description: string; projectType: string; projectDate: string;
  createdAt: string; updatedAt: string; adminNote: string; photos: Photo[]; history?: ApplicationHistoryEntry[];
  editReason?: string | null;
}
export interface ApiError { error: string; fieldErrors?: Record<string, string>; }
export interface RegisterInput { name: string; email: string; password: string; city: string; consent: boolean; role?: UserRole; }
export interface LoginInput { email: string; password: string; }
export interface ProfileInput extends Partial<ProfileFields> { name: string; city: string; email?: string; }
export interface PasswordInput { currentPassword: string; newPassword: string; }
export interface ApplicationInput {
  type: ApplicationType; targetId: string | null; modelId: string | null;
  name: string; email: string; phone: string; city: string; height: number | null; age: number | null;
  measurements: string; description: string; projectType: string; projectDate: string;
  consent: boolean; idempotencyKey: string;
}
