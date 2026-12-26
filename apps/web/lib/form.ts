import { useState } from "react";

export type Feedback = { text: string; failed?: boolean };

/** State of a form with one text field. The field keeps its text after a failure and is cleared otherwise. */
export function useTextForm(submit: (value: string) => Promise<Feedback | null>) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function onSubmit() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    const result = await submit(value);
    setBusy(false);
    setFeedback(result);
    if (!result?.failed) setValue("");
  }

  return { value, busy, feedback, onValueChange: setValue, onSubmit };
}
