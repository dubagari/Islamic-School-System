const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const VALID_PATH_PREFIXES = new Set([
    "embed",
    "live",
    "shorts",
    "v",
]);

export const isYouTubeVideoId = (value) =>
    YOUTUBE_VIDEO_ID_PATTERN.test(String(value ?? ""));

export const extractYouTubeVideoId = (value) => {
    const input = String(value ?? "").trim();

    if (!input) {
        return null;
    }

    if (isYouTubeVideoId(input)) {
        return input;
    }

    let url;

    try {
        url = new URL(input);
    } catch {
        return null;
    }

    const hostname = url.hostname.toLowerCase();

    if (hostname === "youtu.be" || hostname.endsWith(".youtu.be")) {
        const videoId = url.pathname.split("/").filter(Boolean)[0];
        return isYouTubeVideoId(videoId) ? videoId : null;
    }

    if (
        hostname !== "youtube.com" &&
        !hostname.endsWith(".youtube.com") &&
        hostname !== "youtube-nocookie.com" &&
        !hostname.endsWith(".youtube-nocookie.com")
    ) {
        return null;
    }

    const fromQuery = url.searchParams.get("v");

    if (isYouTubeVideoId(fromQuery)) {
        return fromQuery;
    }

    const parts = url.pathname.split("/").filter(Boolean);

    if (
        parts.length >= 2 &&
        VALID_PATH_PREFIXES.has(parts[0]) &&
        isYouTubeVideoId(parts[1])
    ) {
        return parts[1];
    }

    return null;
};

export const buildYouTubeWatchUrl = (videoId) =>
    isYouTubeVideoId(videoId)
        ? `https://www.youtube.com/watch?v=${videoId}`
        : null;

export const buildYouTubeEmbedUrl = (videoId) =>
    isYouTubeVideoId(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}`
        : null;
