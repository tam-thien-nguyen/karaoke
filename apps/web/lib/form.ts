import type { Messages } from "@karaoke/shared";
import { useState } from "react";
import { useText } from "./language";

/** Picks its words when shown, so it follows a change of language. */
export type Feedback = { say: (text: Messages) => string; failed?: boolean };

/** State of a form with one text field. The field is cleared when `submit` has nothing to say. */
export function useTextForm(submit: (value: string) => Promise<Feedback | null>, initialValue = "") {
  const [value, setValue] = useState(initialValue);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const text = useText();

  async function onSubmit() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    const result = await submit(value);
    setBusy(false);
    setFeedback(result);
    if (!result) setValue("");
  }

  return {
    value,
    busy,
    feedback: feedback && { text: feedback.say(text), failed: feedback.failed },
    onValueChange: setValue,
    onSubmit,
  };
}
