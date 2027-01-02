import { useLanguage, useText } from "@/lib/language";

/** Who owns the app, in small print. In a column as tall as the screen it stays at the bottom. */
export function Footer() {
  const text = useText();
  if (!useLanguage()) return null;
  return <footer className="mt-auto border-t border-line pt-4 text-xs text-subtle">{text.copyright}</footer>;
}
