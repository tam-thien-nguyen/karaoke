import type { ReactNode } from "react";

export type SongRowProps = {
  title: string;
  detail: string;
  active?: boolean;
  /** A short label for a row that stands out, such as the guest's own song. */
  mark?: string;
  action?: ReactNode;
  /** Makes the whole row a button. */
  onSelect?: () => void;
  /** Shown below the song. */
  children?: ReactNode;
};

export function SongRow({ title, detail, active, mark, action, onSelect, children }: SongRowProps) {
  const song = (
    <>
      <span className="line-clamp-2 text-strong">{title}</span>
      <span className="label block">{detail}</span>
    </>
  );
  return (
    <li
      aria-current={active || undefined}
      className="relative border-b border-l-2 border-line border-l-transparent py-3 pr-4 pl-3.5 last:border-b-0 aria-[current]:border-l-accent aria-[current]:bg-raised"
    >
      <div className="flex items-center gap-3">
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
        {action}
      </div>
      {children && <div className="relative mt-3">{children}</div>}
    </li>
  );
}
