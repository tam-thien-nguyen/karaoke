import type { ComponentProps } from "react";
import { Button } from "./Button";

type TextFormProps = Omit<ComponentProps<"input">, "onSubmit"> & {
  label: string;
  submitLabel: string;
  value: string;
  busy: boolean;
  feedback: { text: string; failed?: boolean } | null;
  primary?: boolean;
  /** Puts the button next to the field, for a short button text. */
  inline?: boolean;
  onValueChange: (value: string) => void;
  onSubmit: () => void;
};

/** One labelled text field with its button and the answer to the last submit. */
export function TextForm({
  label,
  submitLabel,
  value,
  busy,
  feedback,
  primary,
  inline,
  onValueChange,
  onSubmit,
  ...input
}: TextFormProps) {
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className={inline ? "flex items-end gap-2" : "space-y-3"}>
        <label className="block min-w-0 flex-1 space-y-2">
          <span className="label block">{label}</span>
          {/* Phones zoom into fields with text smaller than 16px. */}
          <input
            className="block h-12 w-full rounded-xl border border-line bg-background px-4 text-base text-strong placeholder:text-subtle"
            value={value}
            readOnly={busy}
            onChange={(event) => onValueChange(event.target.value)}
            {...input}
          />
        </label>
        <div className={inline ? "grid h-12 shrink-0 items-center" : undefined}>
          <Button type="submit" primary={primary} disabled={busy || !value.trim()}>
            {submitLabel}
          </Button>
        </div>
      </div>
      <p role="status" className={feedback?.failed ? "text-strong" : undefined}>
        {feedback?.text}
      </p>
    </form>
  );
}
