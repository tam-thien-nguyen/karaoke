import type { ReactNode } from "react";

export type SongRowProps = {
  title: string;
  detail: string;
  active?: boolean;
  /** A short label for a row that stands out, such as the guest's own song. */
  mark?: string;
  action?: ReactNode;
  /** On touch screens the action hides under the song until the row is swiped to the left. */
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
      className="relative border-b border-l-2 border-line border-l-transparent bg-surface last:border-b-0 aria-[current]:border-l-accent aria-[current]:bg-raised"
    >
      <div
        className={`flex bg-inherit ${
          swipe
            ? // The 1px at the end is where an open row rests. Safari ignores one without a width.
              "scrollbar-none pointer-coarse:snap-x pointer-coarse:snap-mandatory pointer-coarse:overflow-x-auto pointer-coarse:overscroll-x-contain pointer-coarse:after:-ml-px pointer-coarse:after:w-px pointer-coarse:after:shrink-0 pointer-coarse:after:snap-end pointer-coarse:after:content-['']"
            : ""
        }`}
      >
        <div
          className={`flex min-w-0 flex-1 items-center gap-3 bg-inherit py-3 pr-4 pl-3.5 ${
            swipe ? "pointer-coarse:z-1 pointer-coarse:min-w-full pointer-coarse:snap-start" : ""
          }`}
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
        {action && (
          <div
            className={`flex shrink-0 items-center pr-4 ${
              // It waits under the song, which slides away. A keyboard brings it to the front.
              swipe ? "pointer-coarse:sticky pointer-coarse:right-0 pointer-coarse:pr-0 has-focus-visible:z-2" : ""
            }`}
          >
            {action}
          </div>
        )}
      </div>
      {children && <div className="relative pr-4 pb-3 pl-3.5">{children}</div>}
    </li>
  );
}
