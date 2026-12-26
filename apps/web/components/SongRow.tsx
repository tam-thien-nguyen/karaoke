type SongRowProps = {
  title: string;
  detail: string;
  active?: boolean;
};

export function SongRow({ title, detail, active }: SongRowProps) {
  return (
    <li
      aria-current={active || undefined}
      className="border-b border-line px-4 py-3 text-muted last:border-b-0 aria-[current]:bg-line"
    >
      <p className="truncate text-strong">{title}</p>
      <p className="text-[13px] leading-[18px]">{detail}</p>
    </li>
  );
}
