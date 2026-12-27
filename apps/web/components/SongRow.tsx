import type { ReactNode } from "react";

export type SongRowProps = {
  title: string;
  detail: string;
  active?: boolean;
  /** A short label for a row that stands out, such as the guest's own song. */
  mark?: string;
  action?: ReactNode;
  /** On touch screens the action hides behind the right edge until the row is swiped to the left. */
  swipe?: boolean;
  /** Makes the whole row a button. */
  onSelect?: () => void;
  /** Shown below the song. */
  children?: ReactNode;
};

export function SongRow({ title, detail, active, mark, action, swipe, onSelect, children }: SongRowProps) {
  const song = (
    <>
      <span className="line-clamp-2 text-strong">{title}</span>
      <span className="label block">{detail}</span>
    </>
  );
  return (
    <li
      aria-current={active || undefined}
      className="relative border-b border-l-2 border-line border-l-transparent last:border-b-0 aria-[current]:border-l-accent aria-[current]:bg-raised"
    >
      <div
        className={`flex items-center gap-3 py-3 pr-4 pl-3.5 ${
          swipe
            ? "scroll-pr-4 scroll-pl-3.5 scrollbar-none pointer-coarse:snap-x pointer-coarse:snap-mandatory pointer-coarse:overflow-x-auto pointer-coarse:overscroll-x-contain"
            : ""
        }`}
      >
        <div
          className={`flex min-w-0 flex-1 items-center gap-3 ${swipe ? "snap-start pointer-coarse:min-w-full" : ""}`}
        >
          {onSelect ? (
            <button
              type="button"
              aria-pressed={active}
              onClick={onSelect}
              className="min-w-0 flex-1 cursor-pointer text-left after:absolute after:inset-0"
            >
              {song}
            </button>
          ) : (
            <div className="min-w-0 flex-1">{song}</div>
          )}
          {mark && <p className="label shrink-0 text-accent">{mark}</p>}
        </div>
        {action && <div className="shrink-0 snap-end">{action}</div>}
      </div>
      {children && <div className="relative pr-4 pb-3 pl-3.5">{children}</div>}
    </li>
  );
}
