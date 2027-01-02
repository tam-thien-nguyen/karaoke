import { useLanguage, useText } from "@/lib/language";

/** Who owns the app, in small print at the end of the page. */
export function Footer() {
  const text = useText();
  if (!useLanguage()) return null;
  return <footer className="border-t border-line pt-4 text-xs text-subtle">{text.copyright}</footer>;
}
