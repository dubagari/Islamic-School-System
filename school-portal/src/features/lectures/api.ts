import { baseApi, type ApiEnvelope } from "@/app/api";

export type LectureVisibility = "Public" | "Private";
export type LectureType = "Live" | "Recorded";
export type LectureStatus =
  | "Scheduled"
  | "Live"
  | "Available"
  | "Ended"
  | "Cancelled";

export type LectureUserRef = {
  _id: string;
  fullName?: string;
  username?: string;
  role?: string;
};

export type LectureClassRef = {
  _id: string;
  name?: string;
  isClassTeacher?: boolean;
};

export type LectureClassSubjectRef = {
  _id: string;
  courseCode?: string;
  subject?: { _id: string; name?: string; prefix?: string } | string | null;
  academicClass?: LectureClassRef | string | null;
  academicSemester?: { _id: string; name?: string } | string | null;
};

export type OnlineLecture = {
  _id: string;
  title: string;
  description?: string;
  visibility: LectureVisibility;
  lectureType: LectureType;
  academicClass?: LectureClassRef | string | null;
  classSubject?: LectureClassSubjectRef | string | null;
  presenter?: LectureUserRef | string | null;
  startAt: string | null;
  endAt: string | null;
  youtubeVideoId?: string;
  recordingVideoId?: string;
  youtubeWatchUrl?: string | null;
  youtubeEmbedUrl?: string | null;
  recordingUrl?: string | null;
  recordingEmbedUrl?: string | null;
  status: LectureStatus;
  isLive: boolean;
  isPublished: boolean;
  publishedAt?: string | null;
  notifiedAt?: string | null;
  isCancelled: boolean;
  cancelledAt?: string | null;
  createdBy?: LectureUserRef | string | null;
  createdAt: string;
  updatedAt?: string;
};

export type LectureListParams = {
  page?: number;
  limit?: number;
  status?: LectureStatus | "";
  visibility?: LectureVisibility | "";
  lectureType?: LectureType | "";
  academicClass?: string;
  classSubject?: string;
  search?: string;
};

export type LectureOptions = {
  classes: LectureClassRef[];
  classSubjects: LectureClassSubjectRef[];
};

export type LecturePayload = {
  title: string;
  description?: string;
  visibility: LectureVisibility;
  lectureType: LectureType;
  academicClass?: string | null;
  classSubject?: string | null;
  presenter?: string;
  startAt?: string;
  endAt?: string;
  youtubeUrl: string;
  recordingUrl?: string | null;
  isPublished?: boolean;
};

export type UpdateLecturePayload = Partial<LecturePayload> & { id: string };

const buildParams = (params?: Record<string, unknown>) => {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== "" && value !== null) {
      clean[key] = value;
    }
  }
  return Object.keys(clean).length > 0 ? clean : undefined;
};

export function refId(
  value: { _id: string } | string | null | undefined,
): string {
  return typeof value === "string" ? value : (value?._id ?? "");
}

export function lectureClassName(lecture: OnlineLecture): string {
  const direct = lecture.academicClass;
  if (direct && typeof direct === "object" && direct.name) return direct.name;

  const subject = lecture.classSubject;
  if (subject && typeof subject === "object" && subject.academicClass) {
    const cls = subject.academicClass;
    if (typeof cls === "object" && cls.name) return cls.name;
  }

  return "All active students";
}

export function lectureSubjectName(lecture: OnlineLecture): string | null {
  const subject = lecture.classSubject;
  if (!subject || typeof subject === "string") return null;
  if (subject.subject && typeof subject.subject === "object") {
    return subject.subject.name ?? null;
  }
  return subject.courseCode ?? null;
}

export function youtubeEmbedFromUrl(value: string): string | null {
  const input = value.trim();
  if (!input) return null;

  if (/^[A-Za-z0-9_-]{11}$/.test(input)) {
    return `https://www.youtube-nocookie.com/embed/${input}`;
  }

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }

  const hostname = url.hostname.toLowerCase();
  let id: string | null = null;

  if (hostname === "youtu.be" || hostname.endsWith(".youtu.be")) {
    id = url.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (hostname.includes("youtube")) {
    const fromQuery = url.searchParams.get("v");
    if (fromQuery) {
      id = fromQuery;
    } else {
      const parts = url.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) id = parts[1];
    }
  }

  return id && /^[A-Za-z0-9_-]{11}$/.test(id)
    ? `https://www.youtube-nocookie.com/embed/${id}`
    : null;
}

const lectureApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getManagedLectures: build.query<
      ApiEnvelope<OnlineLecture[]>,
      LectureListParams | undefined
    >({
      query: (params) => ({
        url: "/lectures/manage",
        params: buildParams(params as Record<string, unknown> | undefined),
      }),
      providesTags: ["Lectures"],
    }),
    getLectureOptions: build.query<ApiEnvelope<LectureOptions>, void>({
      query: () => "/lectures/options",
      providesTags: ["Lectures"],
    }),
    getStudentLectures: build.query<
      ApiEnvelope<OnlineLecture[]>,
      LectureListParams | undefined
    >({
      query: (params) => ({
        url: "/lectures/student",
        params: buildParams(params as Record<string, unknown> | undefined),
      }),
      providesTags: ["Lectures"],
    }),
    getStudentLecture: build.query<ApiEnvelope<OnlineLecture>, string>({
      query: (id) => `/lectures/student/${id}`,
      providesTags: ["Lectures"],
    }),
    createLecture: build.mutation<ApiEnvelope<OnlineLecture>, LecturePayload>({
      query: (body) => ({ url: "/lectures", method: "POST", body }),
      invalidatesTags: (_result, error) =>
        error ? [] : ["Lectures", "Notifications"],
    }),
    updateLecture: build.mutation<
      ApiEnvelope<OnlineLecture>,
      UpdateLecturePayload
    >({
      query: ({ id, ...body }) => ({
        url: `/lectures/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ["Lectures", "Notifications"],
    }),
    publishLecture: build.mutation<ApiEnvelope<OnlineLecture>, string>({
      query: (id) => ({
        url: `/lectures/${id}/publish`,
        method: "POST",
      }),
      invalidatesTags: (_result, error) =>
        error ? [] : ["Lectures", "Notifications"],
    }),
    cancelLecture: build.mutation<ApiEnvelope<OnlineLecture>, string>({
      query: (id) => ({
        url: `/lectures/${id}/cancel`,
        method: "POST",
      }),
      invalidatesTags: (_result, error) => (error ? [] : ["Lectures"]),
    }),
  }),
});

export const {
  useGetManagedLecturesQuery,
  useGetLectureOptionsQuery,
  useGetStudentLecturesQuery,
  useGetStudentLectureQuery,
  useCreateLectureMutation,
  useUpdateLectureMutation,
  usePublishLectureMutation,
  useCancelLectureMutation,
} = lectureApi;
