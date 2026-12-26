import type { Entry } from "@karaoke/shared";
import { useEffect, useEffectEvent, useRef, useState } from "react";

export type PlayerEvents = {
  onEnded: (entryId: string) => void;
  onUnplayable: (entryId: string) => void;
};

/**
 * Error codes that mean the video itself cannot play here. Other codes, such as 153
 * (missing referrer), are faults of the page and must not mark a video as broken.
 * https://developers.google.com/youtube/iframe_api_reference#onError
 */
const UNPLAYABLE_CODES = new Set([2, 5, 100, 101, 150]);

export function connectPlayer(
  Player: typeof YT.Player,
  element: HTMLElement,
  events: PlayerEvents,
) {
  let entry: Entry | null = null;
  let ready = false;
  let started = false;

  const player = new Player(element, {
    width: "100%",
    height: "100%",
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady() {
        ready = true;
        if (entry) player.loadVideoById(entry.videoId);
      },
      onStateChange({ data }) {
        if (data === 1) started = true;
        // A late "ended" from the previous video arrives before this one starts.
        if (data === 0 && started && entry) events.onEnded(entry.id);
      },
      onError({ data }) {
        if (entry && UNPLAYABLE_CODES.has(data)) events.onUnplayable(entry.id);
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
export function useYouTubePlayer(entry: Entry | null, events: PlayerEvents) {
  const container = useRef<HTMLDivElement>(null);
  const [player, setPlayer] = useState<ConnectedPlayer | null>(null);
  const onEnded = useEffectEvent(events.onEnded);
  const onUnplayable = useEffectEvent(events.onUnplayable);
  const playEntry = useEffectEvent(() => player?.play(entry));

  useEffect(() => {
    let connected: ConnectedPlayer | undefined;
    let cancelled = false;
    void loadApi().then((YT) => {
      if (cancelled || !container.current) return;
      const element = document.createElement("div");
      container.current.replaceChildren(element);
      connected = connectPlayer(YT.Player, element, {
        onEnded: (entryId) => onEnded(entryId),
        onUnplayable: (entryId) => onUnplayable(entryId),
      });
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
