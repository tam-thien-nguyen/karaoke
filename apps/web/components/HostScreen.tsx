import type { ReactNode } from "react";
import { Heading } from "./Heading";
import { QrCode } from "./QrCode";

type HostScreenProps = {
  title: string;
  subtitle: string;
  qr?: { link: string; label: string };
  children?: ReactNode;
};

/** What the host shows instead of the video. */
export function HostScreen({ title, subtitle, qr, children }: HostScreenProps) {
  return (
    <section className="@container-size min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="flex min-h-full flex-col items-center justify-center gap-8 lg:flex-row lg:gap-[6cqw]">
        <div className="grid max-w-full min-w-0 justify-items-start gap-6 lg:max-w-[45cqw] old:max-w-[45vw]">
          <Heading large title={title} subtitle={subtitle} />
          {children}
        </div>
        {qr && (
          <div className="w-[min(100cqw,50cqh)] shrink-0 lg:w-[min(42cqw,80cqh)] old:ml-[6vw] old:w-[min(40vw,70vh)]">
            <QrCode {...qr} />
          </div>
        )}
      </div>
    </section>
  );
}
