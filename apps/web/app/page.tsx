import { vi as text } from "@karaoke/shared";
import Link from "next/link";
import { Heading } from "@/components/Heading";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-[480px] space-y-6 px-4 py-16">
      <Heading title="Karaoke" subtitle={text.home.subtitle} />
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
