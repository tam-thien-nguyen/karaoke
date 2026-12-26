import type { ErrorCode } from "@karaoke/shared";

const TIMEOUT_MS = 5000;

const ERRORS: Record<number, ErrorCode> = {
  400: "video_not_found",
  401: "video_blocked",
  403: "video_blocked",
  404: "video_not_found",
};

export type VideoLookup = { title: string } | { error: ErrorCode };

/** Asks YouTube for the title, and whether the video may play outside YouTube. */
export async function lookUpVideo(videoId: string): Promise<VideoLookup> {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`;
  // Not AbortSignal.timeout: its timer cannot be cleared, and it keeps the room awake after the answer.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (response.status !== 200) return { error: ERRORS[response.status] ?? "video_check_failed" };
    const { title } = await response.json<{ title?: unknown }>();
    return typeof title === "string" ? { title } : { error: "video_check_failed" };
  } catch {
    return { error: "video_check_failed" };
  } finally {
    clearTimeout(timer);
  }
}
