import { useState } from "preact/hooks";

// Runs one request at a time for a control, and keeps its error for showing beside it. `what` says
// what did not happen when the request fails, such as "The reply was not sent".
export function useAction(what: string) {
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
  return { pending, error, what, run };
}
export type Action = ReturnType<typeof useAction>;
