import type { ReactNode } from "react";

type HeadingProps = {
  title: string;
  subtitle: ReactNode;
  /** For the host screen, which is read from across the room. */
  large?: boolean;
  /** Controls in the row of the title, at the right edge. */
  aside?: ReactNode;
};

export function Heading({ title, subtitle, large, aside }: HeadingProps) {
  return (
    <header
      className={`font-medium text-balance wrap-anywhere ${
        large ? "text-2xl lg:text-4xl 2xl:text-6xl 2xl:leading-tight" : "text-lg leading-6"
      }`}
    >
      <div className="beam mb-4 h-0.5 w-14" />
      {/* The controls are taller than the title, so the row moves up to keep the distance to the line above. */}
      <div className={aside ? "-mt-2 flex items-center justify-between gap-4" : undefined}>
        <h1 className="min-w-0 text-strong">{title}</h1>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      <p className="text-subtle">{subtitle}</p>
    </header>
  );
}
