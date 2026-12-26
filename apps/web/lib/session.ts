import type { HostSession } from "@karaoke/shared";
import { useSyncExternalStore } from "react";
import { save, subscribe } from "./storage";

const HOST_KEY = "karaoke.host";
const GUEST_KEY = "karaoke.guest";
const GUEST_NAME_KEY = "karaoke.guestName";

export const saveHostSession = (session: HostSession | null) => save(HOST_KEY, session && JSON.stringify(session));

/** Undefined while the page is prerendered and hydrated, null when this device hosts no room. */
export function useHostSession(): HostSession | null | undefined {
  const stored = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(HOST_KEY),
    () => undefined,
  );
  return stored && JSON.parse(stored);
}

/** The secret that lets the room recognize this device after a refresh. */
function guestToken(): string {
  const stored = localStorage.getItem(GUEST_KEY);
  if (stored) return stored;
  // `crypto.randomUUID` does not exist on plain http, for example when testing over the LAN.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(GUEST_KEY, token);
  return token;
}

/** Null while the page is prerendered and hydrated. */
export function useGuestToken(): string | null {
  return useSyncExternalStore(subscribe, guestToken, () => null);
}

/** The name this guest used last, offered again in the next room. */
export const lastGuestName = () => localStorage.getItem(GUEST_NAME_KEY) ?? "";
export const saveGuestName = (name: string) => save(GUEST_NAME_KEY, name);
