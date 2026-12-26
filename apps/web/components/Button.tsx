import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & {
  primary?: boolean;
  /** Grows on a TV. */
  large?: boolean;
};

export function Button({ primary, large, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`h-10 cursor-pointer rounded-full border px-4 font-medium disabled:cursor-default disabled:opacity-40 ${
        primary
          ? "border-white bg-white text-background"
          : "border-line bg-raised text-strong enabled:hover:border-accent aria-expanded:border-accent"
      } ${large ? "2xl:h-14 2xl:px-8 2xl:text-xl" : ""}`}
      {...props}
    />
  );
}
