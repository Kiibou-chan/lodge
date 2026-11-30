import { useState } from "preact/hooks";

// Runs one request at a time for a control, and keeps its error for showing beside it.
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: () => Promise<unknown>) => {
    setPending(true);
    setError(null);
    try {
      await task();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setPending(false);
    }
  };
  return { pending, error, run };
}
export type Action = ReturnType<typeof useAction>;
