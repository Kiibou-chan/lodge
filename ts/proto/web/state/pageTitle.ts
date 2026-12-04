import { signal } from "@preact/signals";
import { useEffect } from "preact/hooks";

// What the open page names itself beyond its place, such as the plan it shows.
export const pageTitle = signal<string | null>(null);

// Names the page in the browser's tab for as long as it is open.
export function usePageTitle(title: string | null) {
  useEffect(() => {
    pageTitle.value = title;
    return () => {
      pageTitle.value = null;
    };
  }, [title]);
}
