import {
  BookOpen,
  Inbox,
  ListTree,
  type LucideIcon,
  MessagesSquare,
  Settings,
} from "lucide-preact";

export interface Place {
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
}

// In the order of a day with lodge: Waiting is what calls the person back, Chat is where work
// begins, Overview is where she watches it, and Records is what came out. Settings, set up once,
// stands apart at the end.
export const PLACES: readonly Place[] = [
  { path: "/waiting", label: "Waiting", icon: Inbox },
  { path: "/chat", label: "Chat", icon: MessagesSquare },
  { path: "/board", label: "Overview", icon: ListTree },
  { path: "/records", label: "Records", icon: BookOpen },
  { path: "/settings", label: "Settings", icon: Settings },
];
