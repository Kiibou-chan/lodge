import { useEffect, useState } from "preact/hooks";
import { type Layout, type LayoutInput, layOut } from "./elk.ts";

// The layout of a drawing, null while it is worked out; laid out again only when the input
// changes, and a late layout of an earlier input is dropped.
export function useLayout(input: LayoutInput) {
  const [laid, setLaid] = useState<Layout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(input);
  useEffect(() => {
    let current = true;
    layOut(input).then(
      (made) => {
        if (current) setLaid(made);
      },
      (caught: unknown) => {
        if (current) setError(caught instanceof Error ? caught.message : String(caught));
      },
    );
    return () => {
      current = false;
    };
  }, [key]);
  return { laid, error };
}
