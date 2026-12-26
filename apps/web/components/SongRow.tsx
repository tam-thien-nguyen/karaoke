type SongRowProps = {
  title: string;
  detail: string;
  active?: boolean;
};

export function SongRow({ title, detail, active }: SongRowProps) {
  return (
    <li
      aria-current={active || undefined}
      className="border-b border-l-2 border-line border-l-transparent py-3 pr-4 pl-3.5 last:border-b-0 aria-[current]:border-l-accent aria-[current]:bg-raised"
    >
      <p className="truncate text-strong">{title}</p>
      <p className="label">{detail}</p>
    </li>
  );
}
