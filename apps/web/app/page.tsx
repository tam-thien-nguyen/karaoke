import Link from "next/link";
import { Heading } from "@/components/Heading";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-[480px] space-y-6 px-4 py-16">
      <Heading title="Karaoke" subtitle="Quét mã, chọn bài, rồi hát." />
      <p>
        <Link href="/ad-test" className="text-strong underline decoration-accent underline-offset-4">
          Mở trang thử quảng cáo
        </Link>
      </p>
    </main>
  );
}
