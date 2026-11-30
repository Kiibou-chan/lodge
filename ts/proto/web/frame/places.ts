import {
  BookOpen,
  Bot,
  Inbox,
  ListTree,
  type LucideIcon,
  Settings,
  SpellCheck,
  Workflow,
} from "lucide-preact";

export interface Place {
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
  // Present while the place is not built: what it will hold, the step that builds it, and the
  // specification entries it follows.
  readonly stub?: { readonly what: string; readonly step: number; readonly spec: string };
  // Left out of the bar at phone width, where five places fit.
  readonly minor?: boolean;
}

export const PLACES: readonly Place[] = [
  { path: "/waiting", label: "Waiting", icon: Inbox },
  { path: "/records", label: "Records", icon: BookOpen },
  { path: "/board", label: "Overview", icon: ListTree },
  { path: "/sessions", label: "Sessions", icon: Bot },
  {
    path: "/workflow",
    label: "Workflow",
    icon: Workflow,
    minor: true,
    stub: {
      what: "A project's workflow per task kind, and changing it.",
      step: 6,
      spec: "s-fns8m3",
    },
  },
  { path: "/rules", label: "Rules", icon: SpellCheck, minor: true },
  { path: "/settings", label: "Settings", icon: Settings, minor: true },
];
