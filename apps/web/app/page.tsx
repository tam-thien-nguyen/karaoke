"use client";

import Link from "next/link";
import { Heading } from "@/components/Heading";
import { LanguageSelect } from "@/components/LanguageSelect";
import { useLanguage, useText } from "@/lib/language";

export default function HomePage() {
  const text = useText();
  // Waits for the browser's language, so nobody sees the page change its words.
  if (!useLanguage()) return null;

  return (
    <main className="mx-auto w-full max-w-[480px] space-y-6 px-4 py-16">
      <Heading title="Karaoke" subtitle={text.home.subtitle} aside={<LanguageSelect />} />
      <ul>
        <li>
          <Link href="/host" className="inline-block py-2.5 text-strong underline decoration-accent underline-offset-4">
            {text.home.openHost}
          </Link>
        </li>
        <li>
          <Link href="/ad-test" className="inline-block py-2.5 underline decoration-line underline-offset-4">
            {text.home.openAdTest}
          </Link>
        </li>
      </ul>
    </main>
  );
}
