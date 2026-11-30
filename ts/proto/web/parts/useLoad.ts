import { useEffect, useState } from "preact/hooks";

export interface Loaded<T> {
  readonly data: T | null;
  readonly error: string | null;
  // What did not happen when the read fails, for showing before the error.
  readonly what: string;
  readonly reload: () => void;
}
// Reads page data when `deps` change or `reload` is called; a late answer to an earlier read is
// dropped.
export function useLoad<T>(
  read: () => Promise<T>,
  deps: readonly unknown[],
  what = "The page did not load",
): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  // `read` is new on every render, so the caller names what it reads in `deps`.
  useEffect(() => {
    let current = true;
    read().then(
      (value) => {
        if (!current) return;
        setData(value);
        setError(null);
      },
      (caught: unknown) => {
        if (current) setError(caught instanceof Error ? caught.message : String(caught));
      },
    );
    return () => {
      current = false;
    };
  }, [...deps, turn]);
  return { data, error, what, reload: () => setTurn((n) => n + 1) };
}

// Like `useLoad`, and reads again every `ms` milliseconds while `live`.
export function usePolled<T>(
  read: () => Promise<T>,
  deps: readonly unknown[],
  ms: number,
  live = true,
  what?: string,
): Loaded<T> {
  const loaded = useLoad(read, deps, what);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(loaded.reload, ms);
    return () => clearInterval(timer);
  }, [live, ms]);
  return loaded;
}
