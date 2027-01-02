import type { FinishReason, RoomState } from "@karaoke/shared";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import type { RoomSnapshot } from "./room";

/** A song that is over on this screen, whether or not the room knows it yet. */
export type Finished = { entryId: string; reason: FinishReason };

type HostPhase = "empty" | "invite" | "playing";

/** `startedIds` are the songs that need no invitation: started by hand, or next in line after a skip. */
export function hostPhase({ current }: RoomState, startedIds: string[]): HostPhase {
  if (!current) return "empty";
  return startedIds.includes(current.id) ? "playing" : "invite";
}

/** Stays true until the room has moved on, so a finish that got lost goes out again after a reconnect. */
export function isFinishDue(room: RoomSnapshot, finished: Finished | null): boolean {
  return room.status === "open" && finished !== null && room.state?.current?.id === finished.entryId;
}

/** `lanAddress` is set by `yarn dev`, because a phone cannot open a `localhost` link. */
export function joinLink(pageUrl: string, code: string, lanAddress?: string): string {
  const link = new URL(`/join?room=${code}`, pageUrl);
  if (lanAddress && link.hostname === "localhost") link.hostname = lanAddress;
  return link.href;
}

/** YouTube answers error 150 for most music videos on pages without a name, such as `http://192.168.1.20:3000`. */
export function isIpAddress(hostname: string): boolean {
  return /^\d+(\.\d+){3}$/.test(hostname) || hostname.startsWith("[");
}

/** Counts down once per `id` and returns the seconds left. Counts nothing while `id` is null. */
export function useCountdown(id: string | null, seconds: number, onDone: () => void) {
  const [left, setLeft] = useState(seconds);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    if (id === null) return;
    const endsAt = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setLeft(next);
      if (next > 0) return;
      clearInterval(timer);
      done();
    }, 1000);
    return () => {
      clearInterval(timer);
      setLeft(seconds);
    };
  }, [id, seconds]);

  return left;
}

/** True once nobody has touched mouse, screen or keyboard for `seconds`. Always false while `watching` is false. */
export function useIdle(watching: boolean, seconds: number): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    if (!watching) return;
    let timer = setTimeout(() => setIdle(true), seconds * 1000);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), seconds * 1000);
    };
    // Chromium 79 ignores `signal`, so the listeners are removed by hand.
    const events = ["pointermove", "pointerdown", "keydown"];
    for (const event of events) window.addEventListener(event, wake);
    return () => {
      for (const event of events) window.removeEventListener(event, wake);
      clearTimeout(timer);
      setIdle(false);
    };
  }, [watching, seconds]);

  return idle;
}

function subscribeToFullscreen(listener: () => void) {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
}

/** Shows the whole page in full screen, so that the bar and the QR code stay visible. */
export function useFullscreen() {
  const isFullscreen = useSyncExternalStore(
    subscribeToFullscreen,
    () => document.fullscreenElement !== null,
    () => false,
  );
  return {
    /** iPhones cannot show a page in full screen. */
    canFullscreen: document.fullscreenEnabled,
    isFullscreen,
    toggleFullscreen: () =>
      isFullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen(),
  };
}
