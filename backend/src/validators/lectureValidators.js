import { z } from "zod";

import { dateString, objectId } from "./common.js";
import { extractYouTubeVideoId } from "../utils/youtube.js";

const paginationFields = {
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
};

export const lectureVisibility = z.enum(["Public", "Private"]);
export const lectureType = z.enum(["Live", "Recorded"]);

export const lectureStatus = z.enum([
    "Scheduled",
    "Live",
    "Available",
    "Ended",
    "Cancelled",
]);

const youtubeUrl = z
    .string()
    .trim()
    .min(1, "A YouTube video URL is required.")
    .max(500)
    .refine(
        (value) => Boolean(extractYouTubeVideoId(value)),
        "Enter a valid YouTube video URL."
    );

const optionalYoutubeUrl = z
    .string()
    .trim()
    .max(500)
    .refine(
        (value) =>
            value === "" ||
            Boolean(extractYouTubeVideoId(value)),
        "Enter a valid YouTube video URL."
    );

const hasValidTimeRange = (data) =>
    !data.startAt ||
    !data.endAt ||
    Date.parse(data.endAt) > Date.parse(data.startAt);

const timeRangeMessage = {
    message: "The end time must be after the start time.",
    path: ["endAt"],
};

export const createLectureSchema = z
    .object({
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().max(5000).optional(),
        visibility: lectureVisibility.optional(),
        lectureType: lectureType.optional(),
        academicClass: objectId.nullable().optional(),
        classSubject: objectId.nullable().optional(),
        presenter: objectId.optional(),
        startAt: dateString.optional(),
        endAt: dateString.optional(),
        youtubeUrl,
        recordingUrl: optionalYoutubeUrl.nullable().optional(),
        isPublished: z.boolean().optional(),
    })
    .refine(hasValidTimeRange, timeRangeMessage);

export const updateLectureSchema = z
    .object({
        title: z.string().trim().min(1).max(200).optional(),
        description: z.string().trim().max(5000).optional(),
        visibility: lectureVisibility.optional(),
        lectureType: lectureType.optional(),
        academicClass: objectId.nullable().optional(),
        classSubject: objectId.nullable().optional(),
        presenter: objectId.optional(),
        startAt: dateString.optional(),
        endAt: dateString.optional(),
        youtubeUrl: youtubeUrl.optional(),
        recordingUrl: optionalYoutubeUrl.nullable().optional(),
        isPublished: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field must be provided.",
    })
    .refine(hasValidTimeRange, timeRangeMessage);

export const lectureQuerySchema = z
    .object({
        status: lectureStatus.optional(),
        visibility: lectureVisibility.optional(),
        lectureType: lectureType.optional(),
        academicClass: objectId.optional(),
        classSubject: objectId.optional(),
        search: z.string().trim().max(150).optional(),
        ...paginationFields,
    })
    .passthrough();

export const publicLectureQuerySchema = z
    .object({
        status: z
            .enum(["Scheduled", "Live", "Available", "Ended"])
            .optional(),
        search: z.string().trim().max(150).optional(),
        ...paginationFields,
    })
    .passthrough();

export const studentLectureQuerySchema = lectureQuerySchema;
