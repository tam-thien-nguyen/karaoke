import type { Entry, FinishReason } from "@karaoke/shared";
import { useEffect, useEffectEvent, useRef, useState } from "react";

type OnFinished = (entryId: string, reason: FinishReason) => void;

/**
 * The error codes after which the next song has to play. The server hides `unplayable` videos from
 * later searches. Code 5 does not hide a video, because it also comes when the stream breaks halfway.
 * Other codes, such as 153 (missing referrer), are faults of the page.
 * https://developers.google.com/youtube/iframe_api_reference#onError
 */
const FINISHING_ERRORS: Record<number, FinishReason | undefined> = {
  2: "unplayable",
  5: "skipped",
  100: "unplayable",
  101: "unplayable",
  150: "unplayable",
};

export function connectPlayer(
  Player: typeof YT.Player,
  element: HTMLElement,
  onFinished: OnFinished,
) {
  let entry: Entry | null = null;
  let ready = false;
  let started = false;

  const player = new Player(element, {
    width: "100%",
    height: "100%",
    // The page has its own full screen button. The one of the player would leave out the bar and the QR code.
    playerVars: { playsinline: 1, rel: 0, fs: 0 },
    events: {
      onReady() {
        ready = true;
        if (entry) player.loadVideoById(entry.videoId);
      },
      onStateChange({ data }) {
        if (data === 1) started = true;
        // A late "ended" from the previous video arrives before this one starts.
        if (data === 0 && started && entry) onFinished(entry.id, "ended");
      },
      onError({ data }) {
        const reason = FINISHING_ERRORS[data];
        if (entry && reason) onFinished(entry.id, reason);
      },
    },
  });

  return {
    play(next: Entry | null) {
      entry = next;
      started = false;
      if (!ready) return;
      if (next) player.loadVideoById(next.videoId);
      else player.stopVideo();
    },
    currentTime: () => (ready ? player.getCurrentTime() : 0),
    seekNearEnd: () => player.seekTo(Math.max(0, player.getDuration() - 10), true),
    destroy: () => player.destroy(),
  };
}

type ConnectedPlayer = ReturnType<typeof connectPlayer>;

let api: Promise<typeof YT> | undefined;

function loadApi() {
  api ??= new Promise((resolve) => {
    Object.assign(window, { onYouTubeIframeAPIReady: () => resolve(window.YT) });
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.append(script);
  });
  return api;
}

/** Plays `entry` in one player that stays mounted from song to song. */
export function useYouTubePlayer(entry: Entry | null, onFinished: OnFinished) {
  const container = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<ConnectedPlayer | null>(null);
  const reportFinished = useEffectEvent(onFinished);
  const playEntry = useEffectEvent(() => player?.play(entry));

  useEffect(() => {
    let connected: ConnectedPlayer | undefined;
    let cancelled = false;
    void loadApi().then((YT) => {
      if (cancelled || !container.current) return;
      const element = document.createElement("div");
      container.current.replaceChildren(element);
      connected = connectPlayer(YT.Player, element, (entryId, reason) => reportFinished(entryId, reason));
      setPlayer(connected);
    });
    return () => {
      cancelled = true;
      connected?.destroy();
      setPlayer(null);
    };
  }, []);

  const entryId = entry?.id;
  useEffect(() => {
    playEntry();
  }, [player, entryId]);

  return { container, player };
}
