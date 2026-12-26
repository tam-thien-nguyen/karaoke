import type { ReactNode } from "react";

type HeadingProps = {
  title: string;
  subtitle: string;
  /** For the host screen, which is read from across the room. */
  large?: boolean;
  /** Controls at the right edge. */
  aside?: ReactNode;
};

export function Heading({ title, subtitle, large, aside }: HeadingProps) {
  return (
    <header className="flex items-start justify-between gap-4">
      <div
        className={`min-w-0 font-medium text-balance wrap-anywhere ${
          large ? "text-2xl lg:text-4xl 2xl:text-6xl 2xl:leading-tight" : "text-lg leading-6"
        }`}
      >
        <div className="beam mb-4 h-0.5 w-14" />
        <h1 className="text-strong">{title}</h1>
        <p className="text-subtle">{subtitle}</p>
      </div>
      {aside && <div className="flex shrink-0 flex-col items-end gap-2">{aside}</div>}
    </header>
  );
}
