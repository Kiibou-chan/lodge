import { BookOpen, Bot, Inbox, Kanban, type LucideIcon, Settings, Workflow } from "lucide-preact";

export interface Place {
  readonly path: string;
  readonly label: string;
  readonly icon: LucideIcon;
  // Present while the place is not built: what it will hold, the step that builds it, and the
  // specification entries it follows.
  readonly stub?: { readonly what: string; readonly step: number | null; readonly spec: string };
  // Left out of the bar at phone width, where five places fit.
  readonly minor?: boolean;
}

export const PLACES: readonly Place[] = [
  { path: "/waiting", label: "Waiting", icon: Inbox },
  {
    path: "/records",
    label: "Records",
    icon: BookOpen,
    stub: {
      what: "The specification outline, areas, decisions, entries, and threads, with confirming.",
      step: 2,
      spec: "s-y019g9",
    },
  },
  {
    path: "/board",
    label: "Board",
    icon: Kanban,
    stub: {
      what: "A project's task cards grouped by workflow step, and a page per task.",
      step: 3,
      spec: "s-bxws89, s-h1e6jc",
    },
  },
  {
    path: "/sessions",
    label: "Sessions",
    icon: Bot,
    stub: {
      what: "Running sessions, talking to one in its thread, and launching one.",
      step: 5,
      spec: "s-anc255, s-18jj1r",
    },
  },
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
  {
    path: "/settings",
    label: "Settings",
    icon: Settings,
    minor: true,
    stub: {
      what: "Passkeys, agent tokens, and machines, as the built page has them.",
      step: null,
      spec: "",
    },
  },
];
