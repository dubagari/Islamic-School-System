import { useEffect, useState, type FormEvent } from "react";
import {
  Ban,
  ExternalLink,
  PencilLine,
  Plus,
  Radio,
  Search,
} from "lucide-react";

import { Alert } from "@/components/ui/Alert";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import {
  Input,
  InputField,
  Select,
  SelectField,
  TextareaField,
} from "@/components/ui/Fields";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { PagedFooter } from "@/components/ui/Pagination";
import { PageHeader } from "@/components/ui/PageHeader";

import {
  lectureClassName,
  lectureSubjectName,
  refId,
  useCancelLectureMutation,
  useCreateLectureMutation,
  useGetLectureOptionsQuery,
  useGetManagedLecturesQuery,
  usePublishLectureMutation,
  useUpdateLectureMutation,
  youtubeEmbedFromUrl,
  type LectureClassSubjectRef,
  type LectureOptions,
  type LecturePayload,
  type LectureStatus,
  type LectureType,
  type LectureVisibility,
  type OnlineLecture,
} from "@/features/lectures/api";
import { apiErrorInfo } from "@/features/academic/api";

const PAGE_SIZE = 20;

const STATUSES: LectureStatus[] = [
  "Scheduled",
  "Live",
  "Available",
  "Ended",
  "Cancelled",
];

const LECTURE_TYPES: LectureType[] = ["Live", "Recorded"];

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

function toLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  ].join("T");
}

function defaultForm(): LectureFormState {
  const start = new Date(Date.now() + 5 * 60 * 1000);
  const end = new Date(Date.now() + 65 * 60 * 1000);
  return {
    title: "",
    description: "",
    visibility: "Private",
    lectureType: "Live",
    academicClass: "",
    classSubject: "",
    startAt: toLocalInput(start.toISOString()),
    endAt: toLocalInput(end.toISOString()),
    youtubeUrl: "",
    recordingUrl: "",
  };
}

function statusTone(status: LectureStatus): BadgeTone {
  switch (status) {
    case "Live":
      return "success";
    case "Scheduled":
      return "info";
    case "Available":
      return "info";
    case "Cancelled":
      return "danger";
    default:
      return "neutral";
  }
}

type LectureFormState = {
  title: string;
  description: string;
  visibility: LectureVisibility;
  lectureType: LectureType;
  academicClass: string;
  classSubject: string;
  startAt: string;
  endAt: string;
  youtubeUrl: string;
  recordingUrl: string;
};

type LectureFormErrors = Partial<Record<keyof LectureFormState, string>>;

function LectureFormDialog({
  open,
  onClose,
  editing,
  options,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editing: OnlineLecture | null;
  options: LectureOptions | undefined;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<LectureFormState>(defaultForm);
  const [errors, setErrors] = useState<LectureFormErrors>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitMode, setSubmitMode] = useState<"draft" | "publish" | null>(
    null,
  );

  const [createLecture] = useCreateLectureMutation();
  const [updateLecture] = useUpdateLectureMutation();

  useEffect(() => {
    if (!open) return;

    setErrors({});
    setBannerError(null);
    setSubmitMode(null);

    if (editing) {
      setForm({
        title: editing.title,
        description: editing.description ?? "",
        visibility: editing.visibility,
        lectureType: editing.lectureType,
        academicClass: refId(editing.academicClass),
        classSubject: refId(editing.classSubject),
        startAt: toLocalInput(editing.startAt),
        endAt: toLocalInput(editing.endAt),
        youtubeUrl: editing.youtubeWatchUrl ?? "",
        recordingUrl: editing.recordingUrl ?? "",
      });
    } else {
      setForm(defaultForm());
    }
  }, [open, editing]);

  const update = <K extends keyof LectureFormState>(
    key: K,
    value: LectureFormState[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const classSubjects = options?.classSubjects ?? [];
  const visibleSubjects = form.academicClass
    ? classSubjects.filter(
        (item) => refId(item.academicClass) === form.academicClass,
      )
    : classSubjects;

  const handleClassChange = (value: string) => {
    setForm((prev) => {
      const currentSubject = classSubjects.find(
        (item) => item._id === prev.classSubject,
      );
      const keepSubject =
        !value || refId(currentSubject?.academicClass) === value;
      return {
        ...prev,
        academicClass: value,
        classSubject: keepSubject ? prev.classSubject : "",
      };
    });
    setErrors((prev) => ({ ...prev, academicClass: undefined }));
  };

  const handleSubjectChange = (value: string) => {
    const subject = classSubjects.find((item) => item._id === value);
    setForm((prev) => ({
      ...prev,
      classSubject: value,
      academicClass: subject
        ? refId(subject.academicClass) || prev.academicClass
        : prev.academicClass,
    }));
    setErrors((prev) => ({ ...prev, classSubject: undefined }));
  };

  const previewUrl = youtubeEmbedFromUrl(form.youtubeUrl);
  const alreadyPublished = editing?.isPublished === true;

  const submit = (publish: boolean) => {
    const nextErrors: LectureFormErrors = {};
    const title = form.title.trim();
    const youtubeUrl = form.youtubeUrl.trim();
    const isLive = form.lectureType === "Live";
    const start = isLive ? new Date(form.startAt) : null;
    const end = isLive ? new Date(form.endAt) : null;

    if (!title) nextErrors.title = "Lecture title is required.";

    if (isLive) {
      if (!form.startAt) nextErrors.startAt = "Start time is required.";
      if (!form.endAt) nextErrors.endAt = "End time is required.";

      if (form.startAt && form.endAt) {
        if (
          Number.isNaN(start?.getTime()) ||
          Number.isNaN(end?.getTime()) ||
          (end?.getTime() ?? 0) <= (start?.getTime() ?? 0)
        ) {
          nextErrors.endAt = "End time must be after the start time.";
        }
      }
    }

    if (!youtubeUrl) {
      nextErrors.youtubeUrl = isLive
        ? "YouTube live stream link is required."
        : "YouTube video link is required.";
    } else if (!youtubeEmbedFromUrl(youtubeUrl)) {
      nextErrors.youtubeUrl =
        "Enter a valid YouTube watch, live, Shorts, youtu.be link, or 11-character video ID.";
    }

    if (
      isLive &&
      form.recordingUrl.trim() &&
      !youtubeEmbedFromUrl(form.recordingUrl)
    ) {
      nextErrors.recordingUrl =
        "Enter a valid YouTube recording link or 11-character video ID.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setBannerError("Please fix the highlighted fields and try again.");
      return;
    }

    const payload: LecturePayload = {
      title,
      description: form.description.trim() || undefined,
      visibility: form.visibility,
      lectureType: form.lectureType,
      academicClass:
        form.visibility === "Private" ? form.academicClass || null : null,
      classSubject:
        form.visibility === "Private" ? form.classSubject || null : null,
      ...(isLive && start && end
        ? {
            startAt: start.toISOString(),
            endAt: end.toISOString(),
            recordingUrl: form.recordingUrl.trim() || null,
          }
        : {}),
      youtubeUrl,
      isPublished: publish || alreadyPublished,
    };

    setSubmitMode(publish || alreadyPublished ? "publish" : "draft");
    setBannerError(null);

    void (async () => {
      try {
        if (editing) {
          await updateLecture({ id: editing._id, ...payload }).unwrap();
          onSaved(
            alreadyPublished
              ? "Lecture updated successfully."
              : publish
                ? "Lecture saved and published. Eligible students were notified."
                : "Lecture draft updated successfully.",
          );
        } else {
          await createLecture(payload).unwrap();
          onSaved(
            publish
              ? "Lecture published. Eligible students were notified."
              : "Lecture saved as a draft.",
          );
        }
        onClose();
      } catch (error) {
        const info = apiErrorInfo(error);
        const mapped: LectureFormErrors = {};
        for (const [key, value] of Object.entries(info.fieldErrors ?? {})) {
          if (key in form) mapped[key as keyof LectureFormState] = value;
        }
        setErrors(mapped);
        setBannerError(info.message);
      } finally {
        setSubmitMode(null);
      }
    })();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? "Edit online lecture" : "Create online lecture"}
      description="Students join through the portal. Public lectures also appear on the school website."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={!!submitMode}>
            Cancel
          </Button>
          {!alreadyPublished && (
            <Button
              variant="outline"
              loading={submitMode === "draft"}
              disabled={submitMode === "publish"}
              onClick={() => submit(false)}
            >
              Save draft
            </Button>
          )}
          <Button
            loading={submitMode === "publish"}
            disabled={submitMode === "draft"}
            onClick={() => submit(true)}
          >
            {alreadyPublished ? "Save changes" : "Publish now"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          submit(false);
        }}
      >
        {bannerError && (
          <Alert tone="error" onDismiss={() => setBannerError(null)}>
            {bannerError}
          </Alert>
        )}

        <InputField
          label="Title"
          required
          placeholder="e.g. Live Tafsir: Surah Al-Kahf"
          value={form.title}
          error={errors.title}
          onChange={(event) => update("title", event.target.value)}
        />

        <TextareaField
          label="Description"
          rows={3}
          placeholder="What will be covered in this lecture?"
          value={form.description}
          onChange={(event) => update("description", event.target.value)}
        />

        <SelectField
          label="Lecture type"
          hint="Live lectures use a scheduled YouTube stream. Recorded videos are available immediately when published."
          value={form.lectureType}
          onChange={(event) => {
            const lectureType = event.target.value as LectureType;
            const defaults = defaultForm();
            setForm((prev) => ({
              ...prev,
              lectureType,
              recordingUrl:
                lectureType === "Recorded" ? "" : prev.recordingUrl,
              startAt:
                lectureType === "Live" && !prev.startAt
                  ? defaults.startAt
                  : prev.startAt,
              endAt:
                lectureType === "Live" && !prev.endAt
                  ? defaults.endAt
                  : prev.endAt,
            }));
            setErrors((prev) => ({
              ...prev,
              startAt: undefined,
              endAt: undefined,
              recordingUrl: undefined,
            }));
          }}
        >
          {LECTURE_TYPES.map((type) => (
            <option key={type} value={type}>
              {type === "Live"
                ? "Live stream - scheduled session"
                : "Recorded video - available now"}
            </option>
          ))}
        </SelectField>

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Visibility"
            value={form.visibility}
            onChange={(event) => {
              const visibility = event.target.value as LectureVisibility;
              setForm((prev) => ({
                ...prev,
                visibility,
                academicClass:
                  visibility === "Public" ? "" : prev.academicClass,
                classSubject:
                  visibility === "Public" ? "" : prev.classSubject,
              }));
            }}
          >
            <option value="Private">Private - enrolled students only</option>
            <option value="Public">Public - school website</option>
          </SelectField>

          <div className="flex items-end">
            <p className="rounded-lg bg-ink-50 px-3 py-2 text-xs text-ink-600">
              {form.visibility === "Public"
                ? "Visible to everyone on the public lectures page."
                : form.academicClass
                  ? "Visible only to active students in the selected class."
                  : "Visible to all active students in the portal."}
            </p>
          </div>
        </div>

        {form.visibility === "Private" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              label="Class"
              hint="Leave empty to target every active student."
              value={form.academicClass}
              error={errors.academicClass}
              onChange={(event) => handleClassChange(event.target.value)}
            >
              <option value="">All active students</option>
              {(options?.classes ?? []).map((cls) => (
                <option key={cls._id} value={cls._id}>
                  {cls.name ?? "Unnamed class"}
                </option>
              ))}
            </SelectField>

            <SelectField
              label="Class subject"
              hint="Optional. Selecting a subject sets its class."
              value={form.classSubject}
              error={errors.classSubject}
              onChange={(event) => handleSubjectChange(event.target.value)}
            >
              <option value="">No specific subject</option>
              {visibleSubjects.map((subject) => (
                <option key={subject._id} value={subject._id}>
                  {subjectLabel(subject)}
                </option>
              ))}
            </SelectField>
          </div>
        )}

        {form.lectureType === "Live" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Starts at"
              type="datetime-local"
              required
              value={form.startAt}
              error={errors.startAt}
              onChange={(event) => update("startAt", event.target.value)}
            />
            <InputField
              label="Ends at"
              type="datetime-local"
              required
              value={form.endAt}
              error={errors.endAt}
              onChange={(event) => update("endAt", event.target.value)}
            />
          </div>
        )}

        <InputField
          label={
            form.lectureType === "Live"
              ? "YouTube live stream link"
              : "YouTube video link"
          }
          required
          placeholder="https://www.youtube.com/watch?v=..."
          hint={
            form.lectureType === "Live"
              ? "Use an Unlisted YouTube live stream for private lectures. YouTube Private videos cannot be embedded."
              : "Use an Unlisted YouTube recording. YouTube Private videos cannot be embedded."
          }
          value={form.youtubeUrl}
          error={errors.youtubeUrl}
          onChange={(event) => update("youtubeUrl", event.target.value)}
        />

        {form.lectureType === "Live" && (
          <InputField
            label="Recording link (optional)"
            placeholder="https://youtu.be/..."
            hint="A separate recording link if the live video will not remain available."
            value={form.recordingUrl}
            error={errors.recordingUrl}
            onChange={(event) => update("recordingUrl", event.target.value)}
          />
        )}

        <div>
          <p className="mb-1.5 text-xs font-medium text-ink-700">
            Preview
          </p>
          {previewUrl ? (
            <div className="overflow-hidden rounded-lg border border-ink-200 bg-ink-950">
              <iframe
                src={previewUrl}
                title="Lecture video preview"
                className="aspect-video w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          ) : (
            <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed border-ink-200 bg-ink-50 px-4 text-center text-xs text-ink-500">
              Paste a YouTube link to preview the lecture player.
            </div>
          )}
        </div>
      </form>
    </Dialog>
  );
}

function subjectLabel(subject: LectureClassSubjectRef): string {
  const className = (() => {
    const cls = subject.academicClass;
    return cls && typeof cls === "object" ? cls.name : "";
  })();
  const subjectName =
    subject.subject && typeof subject.subject === "object"
      ? subject.subject.name
      : subject.courseCode;

  const label = subjectName ?? "Unnamed subject";
  return className ? `${className} - ${label}` : label;
}

export function OnlineLecturesPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<LectureStatus | "">("");
  const [visibility, setVisibility] = useState<LectureVisibility | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OnlineLecture | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OnlineLecture | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } =
    useGetManagedLecturesQuery({
      page,
      limit: PAGE_SIZE,
      status,
      visibility,
      search,
    });
  const { data: optionsEnvelope } = useGetLectureOptionsQuery();
  const [publishLecture, { isLoading: publishing }] =
    usePublishLectureMutation();
  const [cancelLecture, { isLoading: cancelling }] =
    useCancelLectureMutation();

  const lectures = data?.data ?? [];
  const pagination = data?.pagination;
  const options = optionsEnvelope?.data;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (lecture: OnlineLecture) => {
    setEditing(lecture);
    setFormOpen(true);
  };

  const handlePublish = async (lecture: OnlineLecture) => {
    setBannerError(null);
    try {
      await publishLecture(lecture._id).unwrap();
      setNotice(
        lecture.visibility === "Private"
          ? "Lecture published. Eligible students were notified."
          : "Lecture published on the public website.",
      );
    } catch (err) {
      setBannerError(apiErrorInfo(err).message);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setBannerError(null);
    try {
      await cancelLecture(cancelTarget._id).unwrap();
      setNotice("Lecture cancelled.");
      setCancelTarget(null);
    } catch (err) {
      setBannerError(apiErrorInfo(err).message);
    }
  };

  const columns: Column<OnlineLecture>[] = [
    {
      key: "title",
      header: "Lecture",
      sortValue: (lecture) => lecture.title,
      render: (lecture) => (
        <div className="max-w-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-medium text-ink-900">{lecture.title}</p>
            <Badge tone={lecture.visibility === "Public" ? "gold" : "neutral"}>
              {lecture.visibility}
            </Badge>
            {!lecture.isPublished && !lecture.isCancelled && (
              <Badge tone="warning">Draft</Badge>
            )}
          </div>
          {lecture.description && (
            <p
              className="mt-0.5 line-clamp-2 text-xs text-ink-500"
              title={lecture.description}
            >
              {lecture.description}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "audience",
      header: "Audience",
      render: (lecture) =>
        lecture.visibility === "Public" ? (
          <Badge tone="info">Public website</Badge>
        ) : (
          <div>
            <p className="text-sm text-ink-800">{lectureClassName(lecture)}</p>
            {lectureSubjectName(lecture) && (
              <p className="text-xs text-ink-500">
                {lectureSubjectName(lecture)}
              </p>
            )}
          </div>
        ),
    },
    {
      key: "schedule",
      header: "Schedule",
      sortValue: (lecture) =>
        lecture.startAt ?? lecture.publishedAt ?? lecture.createdAt,
      render: (lecture) => (
        <span className="text-xs text-ink-600">
          {lecture.lectureType === "Recorded"
            ? `Published ${fmtDateTime(
                lecture.publishedAt ?? lecture.createdAt,
              )}`
            : fmtRange(lecture.startAt, lecture.endAt)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (lecture) => lecture.status,
      render: (lecture) => (
        <span className="inline-flex items-center gap-1.5">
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
          {lecture.isPublished && lecture.visibility === "Private" && (
            <span className="text-[11px] text-ink-400">
              {lecture.notifiedAt ? "Students notified" : "Published"}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "end",
      render: (lecture) => (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {lecture.youtubeWatchUrl && !lecture.isCancelled && (
            <a
              href={lecture.youtubeWatchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-50"
            >
              <ExternalLink className="size-3.5" aria-hidden />
              Open
            </a>
          )}
          {!lecture.isPublished && !lecture.isCancelled && (
            <Button
              size="sm"
              onClick={() => void handlePublish(lecture)}
              disabled={publishing}
            >
              Publish
            </Button>
          )}
          {!lecture.isCancelled && (
            <Button
              size="sm"
              variant="outline"
              icon={<PencilLine className="size-3.5" aria-hidden />}
              onClick={() => openEdit(lecture)}
            >
              Edit
            </Button>
          )}
          {!lecture.isCancelled && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Ban className="size-3.5" aria-hidden />}
              aria-label={`Cancel lecture: ${lecture.title}`}
              onClick={() => setCancelTarget(lecture)}
            >
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Online Lectures"
        description="Schedule YouTube live lectures, share recordings, and publish sessions for the school community."
        actions={
          <Button
            icon={<Plus className="size-4" aria-hidden />}
            onClick={openCreate}
          >
            Create lecture
          </Button>
        }
      />

      {notice && (
        <Alert
          tone="success"
          className="mb-4"
          onDismiss={() => setNotice(null)}
        >
          {notice}
        </Alert>
      )}

      {bannerError && (
        <Alert
          tone="error"
          className="mb-4"
          onDismiss={() => setBannerError(null)}
        >
          {bannerError}
        </Alert>
      )}

      {isError && (
        <Alert tone="error" className="mb-4" title="Could not load lectures">
          <p>{apiErrorInfo(error).message}</p>
          <Button size="sm" variant="outline" className="mt-2" onClick={refetch}>
            Try again
          </Button>
        </Alert>
      )}

      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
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
            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value as LectureStatus | "");
              }}
            >
              <option value="">All statuses</option>
              {STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Filter by visibility"
              value={visibility}
              onChange={(event) => {
                setPage(1);
                setVisibility(
                  event.target.value as LectureVisibility | "",
                );
              }}
            >
              <option value="">All visibility</option>
              <option value="Public">Public</option>
              <option value="Private">Private</option>
            </Select>
          </div>
          <div className="flex items-center gap-2">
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
            {(search || status || visibility) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchInput("");
                  setSearch("");
                  setStatus("");
                  setVisibility("");
                  setPage(1);
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        <DataTable
          columns={columns}
          data={lectures}
          isLoading={isLoading}
          rowKey={(lecture) => lecture._id}
          emptyTitle="No lectures yet"
          emptyDescription="Create a live lecture or upload a recording link to get started."
          emptyAction={
            <Button
              icon={<Plus className="size-4" aria-hidden />}
              onClick={openCreate}
            >
              Create lecture
            </Button>
          }
          mobileCard={(lecture) => (
            <div className="rounded-lg border border-ink-100 bg-white p-4 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-ink-900">{lecture.title}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {lecture.visibility === "Public"
                      ? "Public website"
                      : lectureClassName(lecture)}
                  </p>
                </div>
                <Badge tone={statusTone(lecture.status)}>
                  {lecture.status}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-ink-600">
                {lecture.lectureType === "Recorded"
                  ? `Published ${fmtDateTime(
                      lecture.publishedAt ?? lecture.createdAt,
                    )}`
                  : fmtRange(lecture.startAt, lecture.endAt)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {lecture.youtubeWatchUrl && !lecture.isCancelled && (
                  <a
                    href={lecture.youtubeWatchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary-700"
                  >
                    <ExternalLink className="size-3.5" aria-hidden />
                    Open
                  </a>
                )}
                {!lecture.isPublished && !lecture.isCancelled && (
                  <Button
                    size="sm"
                    onClick={() => void handlePublish(lecture)}
                    disabled={publishing}
                  >
                    Publish
                  </Button>
                )}
                {!lecture.isCancelled && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={<PencilLine className="size-3.5" aria-hidden />}
                    onClick={() => openEdit(lecture)}
                  >
                    Edit
                  </Button>
                )}
                {!lecture.isCancelled && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Ban className="size-3.5" aria-hidden />}
                    onClick={() => setCancelTarget(lecture)}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          )}
        />

        <PagedFooter pagination={pagination} onPageChange={setPage} />
      </Card>

      <LectureFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        options={options}
        onSaved={setNotice}
      />

      <ConfirmDialog
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleCancel()}
        title="Cancel this lecture?"
        description="The lecture will be marked cancelled. Students will no longer see it in their upcoming lectures."
        confirmLabel="Cancel lecture"
        tone="danger"
        loading={cancelling}
      />
    </div>
  );
}
