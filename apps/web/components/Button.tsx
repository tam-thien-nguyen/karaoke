import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & {
  primary?: boolean;
  /** Grows on a TV. */
  large?: boolean;
  /** On touch screens it fills the end of a swiped row, in red. */
  swipe?: boolean;
};

export function Button({ primary, large, swipe, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`h-10 cursor-pointer rounded-full border px-4 font-medium disabled:cursor-default disabled:opacity-40 ${
        primary
          ? "border-white bg-white text-background"
          : "border-line bg-raised text-strong enabled:hover:border-accent aria-expanded:border-accent"
      } ${large ? "2xl:h-14 2xl:px-8 2xl:text-xl" : ""} ${
        swipe
          ? "pointer-coarse:h-full pointer-coarse:rounded-none pointer-coarse:border-0 pointer-coarse:bg-danger pointer-coarse:px-7 pointer-coarse:text-white pointer-coarse:active:brightness-85"
          : ""
      }`}
      {...props}
    />
  );
}
