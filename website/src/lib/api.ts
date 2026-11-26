const configuredApiUrl =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "http://localhost:5000/api/v2" : "https://islamic-school-system.onrender.com/api/v2");

function normalizeApiBaseUrl(url: string): string {
  const normalized = url.trim().replace(/\/+$/, "");
  const baseUrl = normalized
    .replace(/\/api\/v2$/i, "")
    .replace(/\/api$/i, "");
  return `${baseUrl}/api/v2`;
}

const API_BASE_URL = normalizeApiBaseUrl(configuredApiUrl);

export type ApiEnvelope<T> = {
  success: boolean;
  message?: string;
  data?: T;
};

export function apiErrorMessage(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (
    error &&
    typeof error === "object" &&
    "data" in error &&
    (error as { data?: unknown }).data &&
    typeof (error as { data: unknown }).data === "object"
  ) {
    const payload = (error as { data: { message?: string } }).data;
    if (payload?.message) return payload.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body: (ApiEnvelope<T> & { success: boolean }) = await response.json();

  if (!response.ok || !body.success) {
    throw new PayloadError(body.message ?? "Request failed.", response.status);
  }
  return body.data as T;
}

export class PayloadError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type UploadPayload = {
  photoUrl: string;
};

export type PublicAcademicSession = {
  _id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
};

export type PublicAnnouncement = {
  _id: string;
  title: string;
  content: string;
  priority: "Low" | "Normal" | "High" | "Urgent";
  publishAt: string;
  createdAt: string;
};

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { method: "POST", body: formData });
  let body: ApiEnvelope<T> & { success: boolean };
  try {
    body = await response.json();
  } catch {
    throw new PayloadError("Upload failed. Please try again.", response.status);
  }
  if (!response.ok || !body.success) {
    throw new PayloadError(body.message ?? "Upload failed. Please try again.", response.status);
  }
  return body.data as T;
}

export function assetUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL.replace(/\/api\/v2\/?$/, "")}${path}`;
}

export function applicationPdfUrl(applicationNumber: string, phone: string): string {
  return `${API_BASE_URL}/admission-applications/number/${encodeURIComponent(applicationNumber)}/pdf?phone=${encodeURIComponent(phone)}`;
}

export async function fetchPublicAnnouncements(limit = 12): Promise<PublicAnnouncement[]> {
  return apiFetch<PublicAnnouncement[]>(`/announcements/public?limit=${limit}`);
}

export type PublicLectureStatus =
  | "Scheduled"
  | "Live"
  | "Available"
  | "Ended";

export type PublicLecture = {
  _id: string;
  title: string;
  description?: string;
  visibility: "Public";
  lectureType: "Live" | "Recorded";
  presenter?: { _id: string; fullName?: string; username?: string } | string | null;
  startAt: string | null;
  endAt: string | null;
  youtubeWatchUrl?: string | null;
  youtubeEmbedUrl?: string | null;
  recordingUrl?: string | null;
  recordingEmbedUrl?: string | null;
  status: PublicLectureStatus;
  isLive: boolean;
  publishedAt?: string | null;
  createdAt?: string;
};

export async function fetchPublicLectures(limit = 50): Promise<PublicLecture[]> {
  return apiFetch<PublicLecture[]>(`/lectures/public?limit=${limit}`);
}

export async function fetchPublicLecture(id: string): Promise<PublicLecture> {
  return apiFetch<PublicLecture>(`/lectures/public/${encodeURIComponent(id)}`);
}

export async function fetchPublicAcademicSessions(): Promise<PublicAcademicSession[]> {
  return apiFetch<PublicAcademicSession[]>("/academic-sessions/public");
}

export const ACCEPTED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
