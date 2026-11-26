import { useState } from "react";
import {
  CalendarDays,
  ExternalLink,
  PlayCircle,
  Radio,
  Search,
  Video,
} from "lucide-react";

import { Alert } from "@/components/ui/Alert";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Fields";
import { PagedFooter } from "@/components/ui/Pagination";
import { PageHeader } from "@/components/ui/PageHeader";

import {
  lectureClassName,
  lectureSubjectName,
  useGetStudentLecturesQuery,
  type LectureStatus,
  type OnlineLecture,
} from "@/features/lectures/api";

function errorMessage(error: unknown): string {
  const shape = (error ?? {}) as {
    data?: { message?: string };
    message?: string;
  };
  return shape.data?.message ?? shape.message ?? "Request failed.";
}

const PAGE_SIZE = 12;

type TabKey = "" | LectureStatus;

const TABS: { key: TabKey; label: string }[] = [
  { key: "", label: "All" },
  { key: "Scheduled", label: "Upcoming" },
  { key: "Live", label: "Live now" },
  { key: "Available", label: "Recorded" },
  { key: "Ended", label: "Past" },
];

function fmtDateTime(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : date.toLocaleString();
}

function fmtRange(
  startAt: string | null | undefined,
  endAt: string | null | undefined,
): string {
  if (!startAt || !endAt) return "Available now";
  return `${fmtDateTime(startAt)} to ${fmtDateTime(endAt)}`;
}

function fmtSchedule(lecture: OnlineLecture): string {
  if (lecture.lectureType === "Recorded") {
    return `Available ${fmtDateTime(
      lecture.publishedAt ?? lecture.createdAt,
    )}`;
  }
  return fmtRange(lecture.startAt, lecture.endAt);
}

function statusTone(status: LectureStatus): BadgeTone {
  switch (status) {
    case "Live":
      return "success";
    case "Scheduled":
      return "info";
    case "Available":
      return "info";
    case "Ended":
      return "neutral";
    default:
      return "danger";
  }
}

function playbackUrl(lecture: OnlineLecture): string | null {
  if (lecture.status === "Ended" && lecture.recordingEmbedUrl) {
    return lecture.recordingEmbedUrl;
  }
  return lecture.youtubeEmbedUrl ?? null;
}

function presenterName(lecture: OnlineLecture): string | null {
  const presenter = lecture.presenter;
  if (!presenter || typeof presenter === "string") return null;
  return presenter.fullName ?? presenter.username ?? null;
}

function watchLabel(lecture: OnlineLecture): string {
  if (lecture.status === "Live") return "Watch live";
  if (lecture.status === "Available" || lecture.status === "Ended") {
    return "Watch recording";
  }
  return "Open player";
}

export function StudentLecturesPage() {
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<TabKey>("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [player, setPlayer] = useState<OnlineLecture | null>(null);

  const { data, isLoading, isError, error, refetch } =
    useGetStudentLecturesQuery({
      page,
      limit: PAGE_SIZE,
      status: tab || undefined,
      search,
    });

  const lectures = data?.data ?? [];
  const pagination = data?.pagination;

  const openTab = (next: TabKey) => {
    setTab(next);
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Online Lectures"
        description="Join live classes and revisit recordings shared by your teachers."
      />

      {isError && (
        <Alert tone="error" className="mb-4" title="Could not load lectures">
          <p>{errorMessage(error)}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={refetch}>
            Try again
          </Button>
        </Alert>
      )}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap items-center gap-1"
          role="tablist"
          aria-label="Lecture status"
        >
          {TABS.map((item) => (
            <button
              key={item.key || "all"}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => openTab(item.key)}
              className={
                tab === item.key
                  ? "rounded-full bg-primary-700 px-3 py-1.5 text-xs font-semibold text-white"
                  : "rounded-full border border-ink-200 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 transition-colors hover:border-primary-300 hover:text-primary-700"
              }
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 lg:w-72">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-400"
              aria-hidden
            />
            <Input
              className="ps-9"
              placeholder="Search lectures"
              aria-label="Search lectures"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  setPage(1);
                  setSearch(searchInput.trim());
                }
              }}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPage(1);
              setSearch(searchInput.trim());
            }}
          >
            Search
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-52 animate-pulse rounded-card border border-ink-100 bg-white"
            />
          ))}
        </div>
      ) : lectures.length === 0 ? (
        <Card className="flex flex-col items-center justify-center gap-2 py-14 text-center">
          <Video className="size-10 text-ink-300" aria-hidden />
          <p className="text-sm font-medium text-ink-800">
            No lectures to show
          </p>
          <p className="max-w-sm text-xs text-ink-500">
            {tab === "Live"
              ? "There is no live lecture right now. Check upcoming lectures for the next session."
              : tab === "Scheduled"
                ? "No upcoming lectures have been scheduled yet."
                : tab === "Available"
                  ? "No recorded lectures have been published yet."
                  : tab === "Ended"
                    ? "No past lectures are available."
                    : "Lectures shared by your teachers will appear here."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {lectures.map((lecture) => {
            const subject = lectureSubjectName(lecture);
            const presenter = presenterName(lecture);
            const embed = playbackUrl(lecture);

            return (
              <Card
                key={lecture._id}
                className="flex h-full flex-col"
                bodyClassName="flex h-full flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="line-clamp-2 text-sm font-semibold text-ink-900">
                      {lecture.title}
                    </h2>
                    <p className="mt-1 text-xs text-ink-500">
                      {lecture.visibility === "Public"
                        ? "School-wide lecture"
                        : lectureClassName(lecture)}
                      {subject ? ` - ${subject}` : ""}
                    </p>
                  </div>
                  <Badge
                    tone={statusTone(lecture.status)}
                    icon={
                      lecture.status === "Live" ? (
                        <Radio className="size-3" aria-hidden />
                      ) : undefined
                    }
                  >
                    {lecture.status}
                  </Badge>
                </div>

                {lecture.description && (
                  <p className="line-clamp-3 text-xs text-ink-600">
                    {lecture.description}
                  </p>
                )}

                <div className="mt-auto space-y-1.5 border-t border-ink-100 pt-3">
                  <p className="flex items-start gap-1.5 text-xs text-ink-600">
                    <CalendarDays
                      className="mt-0.5 size-3.5 shrink-0 text-ink-400"
                      aria-hidden
                    />
                    <span>{fmtSchedule(lecture)}</span>
                  </p>
                  {presenter && (
                    <p className="text-xs text-ink-500">
                      Presented by {presenter}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    icon={
                      <PlayCircle className="size-4" aria-hidden />
                    }
                    onClick={() => setPlayer(lecture)}
                    disabled={!embed}
                  >
                    {watchLabel(lecture)}
                  </Button>
                  {lecture.youtubeWatchUrl && (
                    <a
                      href={lecture.youtubeWatchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-50"
                    >
                      <ExternalLink className="size-3.5" aria-hidden />
                      YouTube
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="mt-4 rounded-card border border-ink-100 bg-white">
          <PagedFooter pagination={pagination} onPageChange={setPage} />
        </div>
      )}

      <Dialog
        open={!!player}
        onClose={() => setPlayer(null)}
        title={player?.title ?? "Lecture"}
        description={player ? fmtSchedule(player) : undefined}
        size="lg"
        footer={
          player?.recordingUrl ? (
            <a
              href={player.recordingUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-sm font-medium text-ink-800 transition-colors hover:border-primary-300 hover:bg-primary-50"
            >
              <ExternalLink className="size-4" aria-hidden />
              Open recording on YouTube
            </a>
          ) : player?.youtubeWatchUrl ? (
            <a
              href={player.youtubeWatchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-200 bg-white px-3.5 py-2 text-sm font-medium text-ink-800 transition-colors hover:border-primary-300 hover:bg-primary-50"
            >
              <ExternalLink className="size-4" aria-hidden />
              Open on YouTube
            </a>
          ) : null
        }
      >
        {player && playbackUrl(player) ? (
          <div className="space-y-3">
            <div className="overflow-hidden rounded-lg border border-ink-200 bg-ink-950">
              <iframe
                src={playbackUrl(player) ?? ""}
                title={`${player.title} video`}
                className="aspect-video w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
            <p className="text-xs text-ink-500">
              If the video does not play, it may not be available on YouTube yet.
              Use the YouTube link to check the latest status.
            </p>
          </div>
        ) : (
          <Alert tone="warning">
            This lecture does not have a playable YouTube link yet.
          </Alert>
        )}
      </Dialog>
    </div>
  );
}
