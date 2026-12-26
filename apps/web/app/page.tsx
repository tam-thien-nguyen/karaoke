import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto w-full max-w-[400px] space-y-4 px-4 py-16">
      <h1 className="text-strong">Karaoke</h1>
      <p>
        <Link href="/ad-test" className="border-b border-line text-strong">
          Mở trang thử quảng cáo
        </Link>
      </p>
    </main>
  );
}
