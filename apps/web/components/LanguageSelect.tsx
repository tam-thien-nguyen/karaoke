import { LANGUAGE_NAMES, type Language } from "@karaoke/shared";
import { saveLanguage, useLanguage, useText } from "@/lib/language";

/** Changes the language of this device only. */
export function LanguageSelect() {
  const language = useLanguage();
  const text = useText();
  if (!language) return null;
  return (
    // Phones zoom into fields with text smaller than 16px.
    <select
      aria-label={text.language}
      value={language}
      onChange={(event) => saveLanguage(event.target.value as Language)}
      className="h-10 cursor-pointer rounded-full border border-line bg-raised px-3 text-base text-strong hover:border-accent"
    >
      {Object.entries(LANGUAGE_NAMES).map(([code, name]) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </select>
  );
}
