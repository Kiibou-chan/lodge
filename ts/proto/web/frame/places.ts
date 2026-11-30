import { BookOpen, Inbox, ListTree, type LucideIcon, Settings } from "lucide-preact";

export interface Place {
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
}

// Waiting is the one list of what needs the person; Overview and Records are the project's work
// and what it knows; Settings holds what is set up once.
export const PLACES: readonly Place[] = [
  { path: "/waiting", label: "Waiting", icon: Inbox },
  { path: "/board", label: "Overview", icon: ListTree },
  { path: "/records", label: "Records", icon: BookOpen },
  { path: "/settings", label: "Settings", icon: Settings },
];
