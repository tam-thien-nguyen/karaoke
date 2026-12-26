type HeadingProps = {
  title: string;
  subtitle: string;
  /** For the host screen, which is read from across the room. */
  large?: boolean;
};

export function Heading({ title, subtitle, large }: HeadingProps) {
  return (
    <header
      className={`font-medium text-balance wrap-anywhere ${
        large ? "text-2xl lg:text-4xl 2xl:text-6xl 2xl:leading-tight" : "text-lg leading-6"
      }`}
    >
      <div className="beam mb-4 h-0.5 w-14" />
      <h1 className="text-strong">{title}</h1>
      <p className="text-subtle">{subtitle}</p>
    </header>
  );
}
