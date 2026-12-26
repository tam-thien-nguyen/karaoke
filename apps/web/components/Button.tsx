import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & { primary?: boolean };

export function Button({ primary, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`h-10 cursor-pointer rounded-full border px-4 font-medium disabled:cursor-default disabled:opacity-40 ${
        primary
          ? "border-white bg-white text-background"
          : "border-line bg-raised text-strong enabled:hover:border-accent"
      }`}
      {...props}
    />
  );
}
