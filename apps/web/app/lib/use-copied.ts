import { type RefObject, useState } from "react";

/** Copies text and remembers that it did. Selects the field instead when the browser refuses. */
export function useCopied(field: RefObject<HTMLTextAreaElement | HTMLInputElement | null>) {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      field.current?.select(); // Ready to copy by hand.
    }
  };

  return { copied, copy, reset: () => setCopied(false) };
}
