import assert from "node:assert/strict";
import { test } from "node:test";

import {
    buildYouTubeEmbedUrl,
    buildYouTubeWatchUrl,
    extractYouTubeVideoId,
    isYouTubeVideoId,
} from "../src/utils/youtube.js";

const VIDEO_ID = "dQw4w9WgXcQ";

test("accepts supported YouTube URL shapes", () => {
    const urls = [
        `https://www.youtube.com/watch?v=${VIDEO_ID}`,
        `https://www.youtube.com/watch?v=${VIDEO_ID}&t=42s`,
        `https://youtu.be/${VIDEO_ID}`,
        `https://youtu.be/${VIDEO_ID}?si=share-token`,
        `https://www.youtube.com/live/${VIDEO_ID}`,
        `https://www.youtube.com/embed/${VIDEO_ID}`,
        `https://www.youtube.com/shorts/${VIDEO_ID}`,
        `https://m.youtube.com/watch?v=${VIDEO_ID}`,
        `https://www.youtube-nocookie.com/embed/${VIDEO_ID}`,
        VIDEO_ID,
    ];

    for (const url of urls) {
        assert.equal(
            extractYouTubeVideoId(url),
            VIDEO_ID,
            `Expected ${url} to resolve to ${VIDEO_ID}`,
        );
    }
});

test("rejects non-YouTube and malformed values", () => {
    const urls = [
        "",
        "not-a-url",
        "short-id",
        "https://www.tiktok.com/@school/live",
        "https://vimeo.com/12345678901",
        "https://www.youtube.com/watch?v=too-short",
        "https://www.youtube.com/watch?list=playlist-only",
        "https://example.com/watch?v=dQw4w9WgXcQ",
        "https://www.youtube.com/channel/UC1234567890",
    ];

    for (const url of urls) {
        assert.equal(
            extractYouTubeVideoId(url),
            null,
            `Expected ${url} to be rejected`,
        );
    }
});

test("validates 11-character IDs and builds canonical URLs", () => {
    assert.equal(isYouTubeVideoId(VIDEO_ID), true);
    assert.equal(isYouTubeVideoId("too-short"), false);
    assert.equal(isYouTubeVideoId(""), false);

    assert.equal(
        buildYouTubeWatchUrl(VIDEO_ID),
        `https://www.youtube.com/watch?v=${VIDEO_ID}`,
    );
    assert.equal(
        buildYouTubeEmbedUrl(VIDEO_ID),
        `https://www.youtube-nocookie.com/embed/${VIDEO_ID}`,
    );
    assert.equal(buildYouTubeWatchUrl("bad"), null);
    assert.equal(buildYouTubeEmbedUrl(""), null);
});
