import { encode } from "uqr";

type QrCodeProps = {
  link: string;
  label: string;
};

// The standard asks for four empty modules around the code.
const QUIET_ZONE = 4;

/** Dark on white with the link in readable text below, whatever the page looks like. */
export function QrCode({ link, label }: QrCodeProps) {
  const { data, size } = encode(link, { ecc: "M", border: QUIET_ZONE });
  const modules = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")));
  return (
    <figure className="grid gap-3">
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${size} ${size}`}
        shapeRendering="crispEdges"
        className="w-full rounded-2xl bg-white"
      >
        <path d={modules.join("")} fill="black" />
      </svg>
      <figcaption className="text-center font-mono text-strong wrap-anywhere 2xl:text-xl">
        {link.replace(/^https?:\/\//, "")}
      </figcaption>
    </figure>
  );
}
