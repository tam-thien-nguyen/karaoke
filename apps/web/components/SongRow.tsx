import type { ReactNode } from "react";

type SongRowProps = {
  title: string;
  detail: string;
  active?: boolean;
  /** A short label for a row that stands out, such as the guest's own song. */
  mark?: string;
  action?: ReactNode;
};

export function SongRow({ title, detail, active, mark, action }: SongRowProps) {
  return (
    <li
      aria-current={active || undefined}
      className="flex items-center gap-3 border-b border-l-2 border-line border-l-transparent py-3 pr-4 pl-3.5 last:border-b-0 aria-[current]:border-l-accent aria-[current]:bg-raised"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-strong">{title}</p>
        <p className="label">{detail}</p>
      </div>
      {mark && <p className="label shrink-0 text-accent">{mark}</p>}
      {action}
    </li>
  );
}
