import { useEffect, useState } from "preact/hooks";
import { pollDelay } from "./pollDelay.ts";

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
  return useRead(read, deps, what, null);
}

function useRead<T>(
  read: () => Promise<T>,
  deps: readonly unknown[],
  what: string,
  interval: number | null,
): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  // `read` is new on every render, so the caller names what it reads in `deps`.
  useEffect(() => {
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const result = read();
    void result.then(
      (value) => {
        if (!current) return;
        setData(value);
        setError(null);
      },
      (caught: unknown) => {
        if (current) setError(caught instanceof Error ? caught.message : String(caught));
      },
    );
    if (interval !== null)
      void pollDelay(result, interval).then((delay) => {
        if (current) timer = setTimeout(() => setTurn((n) => n + 1), delay);
      });
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [...deps, turn, interval]);
  return { data, error, what, reload: () => setTurn((n) => n + 1) };
}

// Like `useLoad`, and reads again `ms` milliseconds after each read settles while `live`.
export function usePolled<T>(
  read: () => Promise<T>,
  deps: readonly unknown[],
  ms: number,
  live = true,
  what?: string,
): Loaded<T> {
  return useRead(read, deps, what ?? "The page did not load", live ? ms : null);
}
