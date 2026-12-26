import { useState } from "react";

export type Feedback = { text: string; failed?: boolean };

/** State of a form with one text field. The field is cleared when `submit` has nothing to say. */
export function useTextForm(submit: (value: string) => Promise<Feedback | null>, initialValue = "") {
  const [value, setValue] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function onSubmit() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    const result = await submit(value);
    setBusy(false);
    setFeedback(result);
    if (!result) setValue("");
  }

  return { value, busy, feedback, onValueChange: setValue, onSubmit };
}
