type HeadingProps = {
  title: string;
  subtitle: string;
};

export function Heading({ title, subtitle }: HeadingProps) {
  return (
    <header className="text-lg leading-6 font-medium">
      <div className="beam mb-4 h-0.5 w-14" />
      <h1 className="text-strong">{title}</h1>
      <p className="text-subtle">{subtitle}</p>
    </header>
  );
}
