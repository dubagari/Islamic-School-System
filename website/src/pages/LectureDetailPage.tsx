import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarDays,
  ExternalLink,
  Radio,
  TriangleAlert,
  Video,
} from "lucide-react";

import { PageShell } from "@/components/PageShell";
import { PageHero } from "@/pages/AboutPage";
import { Spinner } from "@/components/PageLoader";
import {
  apiErrorMessage,
  fetchPublicLecture,
  type PublicLecture,
} from "@/lib/api";

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function presenterName(lecture: PublicLecture): string | null {
  const presenter = lecture.presenter;
  if (!presenter || typeof presenter === "string") return null;
  return presenter.fullName ?? presenter.username ?? null;
}

function playerUrl(lecture: PublicLecture): string | null {
  if (lecture.status === "Ended" && lecture.recordingEmbedUrl) {
    return lecture.recordingEmbedUrl;
  }
  return lecture.youtubeEmbedUrl ?? null;
}

export function LectureDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [lecture, setLecture] = useState<PublicLecture | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLecture(null);
    setError(null);
    fetchPublicLecture(id)
      .then((item) => {
        if (!cancelled) setLecture(item);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            apiErrorMessage(
              err,
              "This lecture is not available or is no longer public.",
            ),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const embed = lecture ? playerUrl(lecture) : null;
  const presenter = lecture ? presenterName(lecture) : null;

  return (
    <PageShell>
      <PageHero
        eyebrow="Online lecture"
        title={lecture?.title ?? "Online lecture"}
        arabic="درس"
      />

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <Link
          to="/lectures"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-800 transition-colors hover:text-primary-600"
        >
          <ArrowLeft className="size-4" aria-hidden />
          All online lectures
        </Link>

        {error ? (
          <div
            role="alert"
            className="mt-8 flex items-start gap-3 rounded-card border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>{error}</p>
          </div>
        ) : !lecture ? (
          <div
            role="status"
            className="flex flex-col items-center gap-3 px-6 py-20"
          >
            <Spinner className="size-6 text-forest-800" />
            <p className="text-xs font-semibold uppercase tracking-widest text-ink-500">
              Loading lecture...
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div>
              {embed ? (
                <div className="overflow-hidden rounded-card border border-ink-200 bg-ink-950 shadow-card">
                  <iframe
                    src={embed}
                    title={`${lecture.title} video`}
                    className="aspect-video w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-card border border-dashed border-ink-200 bg-white px-6 text-center shadow-card">
                  <Video className="size-10 text-ink-300" aria-hidden />
                  <p className="text-sm font-medium text-ink-800">
                    The video is not available yet
                  </p>
                  <p className="max-w-sm text-xs text-ink-500">
                    Check back when the lecture starts, or use the YouTube link
                    below to see the latest status.
                  </p>
                </div>
              )}

              <div className="mt-5 rounded-card border border-ink-100 bg-white p-6 shadow-card">
                <h2 className="text-sm font-semibold text-ink-900">
                  About this lecture
                </h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-600">
                  {lecture.description ||
                    "No description was provided for this lecture."}
                </p>
              </div>
            </div>

            <aside className="space-y-4">
              <div className="rounded-card border border-ink-100 bg-white p-6 shadow-card">
                <span
                  className={
                    lecture.status === "Live"
                      ? "inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-800 ring-1 ring-inset ring-red-200"
                      : lecture.status === "Scheduled" ||
                          lecture.status === "Available"
                        ? "inline-flex items-center gap-1.5 rounded-full bg-forest-50 px-2.5 py-0.5 text-[11px] font-semibold text-forest-800 ring-1 ring-inset ring-forest-200"
                        : "inline-flex items-center gap-1.5 rounded-full bg-ink-100 px-2.5 py-0.5 text-[11px] font-semibold text-ink-700 ring-1 ring-inset ring-ink-200"
                  }
                >
                  {lecture.status === "Live" ? (
                    <Radio className="size-3" aria-hidden />
                  ) : (
                    <Video className="size-3" aria-hidden />
                  )}
                  {lecture.status}
                </span>

                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                      {lecture.lectureType === "Recorded"
                        ? "Published"
                        : "Schedule"}
                    </dt>
                    <dd className="mt-0.5 flex items-start gap-1.5 text-ink-700">
                      <CalendarDays
                        className="mt-0.5 size-4 shrink-0 text-ink-400"
                        aria-hidden
                      />
                      <span>
                        {lecture.lectureType === "Recorded"
                          ? formatDate(
                              lecture.publishedAt ?? lecture.createdAt,
                            )
                          : `${formatDate(lecture.startAt)} to ${formatDate(
                              lecture.endAt,
                            )}`}
                      </span>
                    </dd>
                  </div>

                  {presenter && (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                        Presenter
                      </dt>
                      <dd className="mt-0.5 text-ink-700">{presenter}</dd>
                    </div>
                  )}
                </dl>

                {lecture.youtubeWatchUrl && (
                  <a
                    href={lecture.youtubeWatchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-primary-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-700"
                  >
                    <ExternalLink className="size-4" aria-hidden />
                    Open on YouTube
                  </a>
                )}
              </div>

              <p className="rounded-card border border-forest-100 bg-forest-50 p-4 text-xs leading-relaxed text-forest-800">
                Enrolled students can access class-only lectures and reminders
                in the student portal.
              </p>
            </aside>
          </div>
        )}
      </section>
    </PageShell>
  );
}
