import { useRouter } from "wouter-preact";

// The first part of every address: this word for all projects, or one project's name.
export const ALL = "all";

// The project every place is narrowed to, or null while all projects show.
export function useScope(): string | null {
  const first = useRouter().base.slice(1);
  return first === ALL ? null : first;
}
