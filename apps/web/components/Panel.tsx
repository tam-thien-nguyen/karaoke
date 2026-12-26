import type { ReactNode } from "react";

type PanelProps = {
  title: string;
  label?: string;
  children: ReactNode;
};

export function Panel({ title, label, children }: PanelProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-3">
        <h2 className="truncate text-strong">{title}</h2>
        {label && <p className="label shrink-0 tracking-wider uppercase">{label}</p>}
      </header>
      {children}
    </section>
  );
}
