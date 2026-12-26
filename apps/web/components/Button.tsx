import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & { primary?: boolean };

export function Button({ primary, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`h-9 cursor-pointer rounded-full px-4 disabled:cursor-default disabled:opacity-40 ${
        primary ? "bg-strong text-background" : "border border-line hover:border-muted"
      }`}
      {...props}
    />
  );
}
