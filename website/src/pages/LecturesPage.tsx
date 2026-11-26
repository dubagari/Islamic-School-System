import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  Inbox,
  Radio,
  TriangleAlert,
  Video,
} from "lucide-react";

import { PageShell, SectionHeading } from "@/components/PageShell";
import { PageHero } from "@/pages/AboutPage";
import { Spinner } from "@/components/PageLoader";
import { portalLinks } from "@/content/site";
import {
  apiErrorMessage,
  fetchPublicLectures,
  type PublicLecture,
} from "@/lib/api";

const statusStyles: Record<string, string> = {
  Live: "bg-red-50 text-red-800 ring-red-200",
  Scheduled: "bg-forest-50 text-forest-800 ring-forest-200",
  Available: "bg-forest-50 text-forest-800 ring-forest-200",
  Ended: "bg-ink-100 text-ink-700 ring-ink-200",
};

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRange(startAt: string | null, endAt: string | null) {
  if (!startAt || !endAt) return "Available now";
  return `${formatDate(startAt)} to ${formatDate(endAt)}`;
}

function scheduleLabel(lecture: PublicLecture) {
  if (lecture.lectureType === "Recorded") {
    return `Published ${formatDate(lecture.publishedAt ?? lecture.createdAt)}`;
  }
  return formatRange(lecture.startAt, lecture.endAt);
}

function presenterName(lecture: PublicLecture): string | null {
  const presenter = lecture.presenter;
  if (!presenter || typeof presenter === "string") return null;
  return presenter.fullName ?? presenter.username ?? null;
}

function LectureCard({ lecture }: { lecture: PublicLecture }) {
  const presenter = presenterName(lecture);

  return (
    <article className="flex h-full flex-col rounded-card border border-ink-100 bg-white p-6 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
            statusStyles[lecture.status] ?? statusStyles.Ended
          }`}
        >
          {lecture.status === "Live" ? (
            <Radio className="size-3" aria-hidden />
          ) : (
            <Video className="size-3" aria-hidden />
          )}
          {lecture.status}
        </span>
        <time
          className="text-[11px] text-ink-400"
          dateTime={
            lecture.startAt ??
            lecture.publishedAt ??
            lecture.createdAt ??
            undefined
          }
        >
          {lecture.lectureType === "Recorded"
            ? `Published ${formatDate(
                lecture.publishedAt ?? lecture.createdAt,
              )}`
            : formatDate(lecture.startAt)}
        </time>
      </div>

      <h2 className="mt-3 text-lg font-bold tracking-tight text-ink-900">
        {lecture.title}
      </h2>

      {presenter && (
        <p className="mt-1 text-xs font-medium text-forest-700">
          Presented by {presenter}
        </p>
      )}

      {lecture.description && (
        <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-ink-600">
          {lecture.description}
        </p>
      )}

      <div className="mt-4 space-y-1.5 border-t border-ink-100 pt-4 text-xs text-ink-500">
        <p className="flex items-start gap-1.5">
          <CalendarDays className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{scheduleLabel(lecture)}</span>
        </p>
      </div>

      <Link
        to={`/lectures/${lecture._id}`}
        className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-800 transition-colors hover:text-primary-600"
      >
        {lecture.status === "Live"
          ? "Watch live"
          : lecture.status === "Available" ||
              lecture.status === "Ended"
            ? "Watch recording"
            : "View lecture"}
      </Link>
    </article>
  );
}

function LectureGroup({
  title,
  description,
  lectures,
}: {
  title: string;
  description: string;
  lectures: PublicLecture[];
}) {
  if (lectures.length === 0) return null;

  return (
    <section className="mt-14 first:mt-0">
      <SectionHeading
        align="start"
        eyebrow="Public lectures"
        title={title}
      />
      <p className="mt-2 max-w-2xl text-sm text-ink-500">{description}</p>
      <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {lectures.map((lecture) => (
          <LectureCard key={lecture._id} lecture={lecture} />
        ))}
      </div>
    </section>
  );
}

export function LecturesPage() {
  const [lectures, setLectures] = useState<PublicLecture[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchPublicLectures(50)
      .then((items) => {
        if (!cancelled) setLectures(items);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            apiErrorMessage(
              err,
              "Could not load online lectures right now. Please try again later.",
            ),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const live = (lectures ?? []).filter(
    (lecture) => lecture.status === "Live",
  );
  const upcoming = (lectures ?? [])
    .filter((lecture) => lecture.status === "Scheduled")
    .sort(
      (a, b) =>
        new Date(a.startAt ?? 0).getTime() -
        new Date(b.startAt ?? 0).getTime(),
    );
  const recorded = (lectures ?? [])
    .filter((lecture) => lecture.status === "Available")
    .sort(
      (a, b) =>
        new Date(b.publishedAt ?? b.createdAt ?? 0).getTime() -
        new Date(a.publishedAt ?? a.createdAt ?? 0).getTime(),
    );
  const past = (lectures ?? [])
    .filter((lecture) => lecture.status === "Ended")
    .sort(
      (a, b) =>
        new Date(b.startAt ?? 0).getTime() -
        new Date(a.startAt ?? 0).getTime(),
    );

  const isEmpty =
    live.length + upcoming.length + recorded.length + past.length === 0;

  return (
    <PageShell>
      <PageHero
        eyebrow="Online lectures"
        title="Live classes & recordings"
        arabic="الدروس"
      />

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <SectionHeading
          align="start"
          eyebrow="Public lectures"
          title="Learn with the madrasa from anywhere"
          description="Public lectures and recordings published by the school. Private class lectures are available to enrolled students in the school portal."
        />

        <div className="mt-10">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-card border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
            >
              <TriangleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden
              />
              <p>{error}</p>
            </div>
          ) : lectures === null ? (
            <div
              role="status"
              className="flex flex-col items-center gap-3 px-6 py-16"
            >
              <Spinner className="size-6 text-forest-800" />
              <p className="text-xs font-semibold uppercase tracking-widest text-ink-500">
                Loading lectures...
              </p>
            </div>
          ) : isEmpty ? (
            <div
              role="status"
              className="flex flex-col items-center gap-3 rounded-card border border-ink-100 bg-white px-6 py-16 text-center shadow-card"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-forest-50 text-forest-800 ring-1 ring-forest-200">
                <Inbox className="size-5" aria-hidden />
              </span>
              <p className="text-sm font-semibold text-ink-800">
                No public lectures yet
              </p>
              <p className="max-w-md text-xs leading-relaxed text-ink-500">
                Public lectures and recordings will appear here when the school
                publishes them. Enrolled students can access class lectures
                through the student portal.
              </p>
            </div>
          ) : (
            <>
              <LectureGroup
                title="Live now"
                description="Sessions currently streaming on YouTube."
                lectures={live}
              />
              <LectureGroup
                title="Upcoming lectures"
                description="Scheduled public sessions. Open a lecture to see the live player."
                lectures={upcoming}
              />
              <LectureGroup
                title="Recorded lectures"
                description="Published recordings available to watch now."
                lectures={recorded}
              />
              <LectureGroup
                title="Past lectures"
                description="Previous public live sessions and recordings."
                lectures={past}
              />
            </>
          )}
        </div>

        <p className="mt-12 text-center text-xs text-ink-400">
          Enrolled students can also find class-only lectures in the{" "}
          <a
            href={portalLinks.portal}
            className="font-semibold text-primary-800 hover:text-primary-600"
          >
            student portal
          </a>
          .
        </p>
      </section>
    </PageShell>
  );
}
