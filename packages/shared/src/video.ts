const VIDEO_ID = /^[\w-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]);

export function isVideoId(value: unknown): value is string {
  return typeof value === "string" && VIDEO_ID.test(value);
}

/** Finds the video in a pasted YouTube link. Returns null when the text is not such a link. */
export function videoIdFromLink(text: string): string | null {
  const link = text.trim();
  // Not `URL.parse`, which iPhones before iOS 18 do not have.
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  } catch {
    return null;
  }
  if (!HOSTS.has(url.hostname)) return null;
  const [first, second] = url.pathname.split("/").filter(Boolean);
  const id =
    url.hostname === "youtu.be"
      ? first
      : ["shorts", "embed", "live"].includes(first)
        ? second
        : url.searchParams.get("v");
  return isVideoId(id) ? id : null;
}
