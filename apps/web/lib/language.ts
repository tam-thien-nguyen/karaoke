import { messages, type Language, type Messages } from "@karaoke/shared";
import { useSyncExternalStore } from "react";
import { save, subscribe } from "./storage";

const LANGUAGE_KEY = "karaoke.language";

const isLanguage = (code: string): code is Language => Object.hasOwn(messages, code);

/** The language chosen on this device, or else the first one the browser asks for that the app has. */
export function pickLanguage(chosen: string | null, preferred: readonly string[]): Language {
  const codes = [chosen ?? "", ...preferred].map((tag) => tag.toLowerCase().split("-")[0]);
  return codes.find(isLanguage) ?? "en";
}

const currentLanguage = () => pickLanguage(localStorage.getItem(LANGUAGE_KEY), navigator.languages);

function subscribeToLanguage(listener: () => void) {
  // Screen readers and hyphenation follow this. The prerendered page cannot know it.
  const setPageLanguage = () => (document.documentElement.lang = currentLanguage());
  setPageLanguage();
  return subscribe(() => {
    setPageLanguage();
    listener();
  });
}

export const saveLanguage = (language: Language) => save(LANGUAGE_KEY, language);

/** Null while the page is prerendered and hydrated. */
export function useLanguage(): Language | null {
  return useSyncExternalStore(subscribeToLanguage, currentLanguage, () => null);
}

export function useText(): Messages {
  return messages[useLanguage() ?? "en"];
}
