import { useLanguage, useText } from "@/lib/language";

/** Who made the app, at the end of the page. */
export function Footer() {
  const text = useText();
  if (!useLanguage()) return null;
  return (
    <footer className="label text-center text-subtle">
      <p>{text.footer.software}</p>
      <p>{text.footer.copyright}</p>
    </footer>
  );
}
