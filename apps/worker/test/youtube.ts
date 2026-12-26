import { expect, vi } from "vitest";

type FakeVideo = {
  id: string;
  title?: string;
  channel?: string;
  embeddable?: boolean;
  duration?: string | null;
  regionRestriction?: { allowed?: string[]; blocked?: string[] };
  ytRating?: string;
};

/** Stands in for the YouTube Data API. Every search finds all of `videos`. */
export function fakeYouTube(videos: FakeVideo[] = []) {
  const youtube = {
    videos,
    /** The text of every search that reached YouTube. */
    searches: [] as string[],
    requests: [] as Request[],
    /** Answers in place of the search. */
    answer: null as null | ((request: Request) => Response | Promise<Response>),
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    youtube.requests.push(request);
    if (url.pathname === "/youtube/v3/search") {
      youtube.searches.push(url.searchParams.get("q")!);
      if (youtube.answer) return youtube.answer(request);
      return Response.json({ items: youtube.videos.map(({ id }) => ({ id: { videoId: id } })) });
    }
    expect(url.pathname).toBe("/youtube/v3/videos");
    const ids = url.searchParams.get("id")!.split(",");
    return Response.json({ items: youtube.videos.filter(({ id }) => ids.includes(id)).map(resource) });
  });
  return youtube;
}

function resource({
  id,
  title = `Karaoke ${id}`,
  channel = "Channel",
  embeddable = true,
  duration = "PT4M",
  regionRestriction,
  ytRating,
}: FakeVideo) {
  return {
    id,
    snippet: { title, channelTitle: channel },
    status: { embeddable },
    contentDetails: { ...(duration && { duration }), regionRestriction, contentRating: { ytRating } },
  };
}

/** The shape of https://developers.google.com/youtube/v3/docs/errors */
export function refusal(status: number, reason: string, message = "No."): Response {
  return Response.json({ error: { code: status, message, errors: [{ message, domain: "youtube", reason }] } }, { status });
}
