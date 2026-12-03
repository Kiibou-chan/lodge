// The log as a time line, and the tree of what goes with something before it is taken back.
import type { TakeBackTarget } from "../../shared/planCalls.ts";
import type { Branch, GoBack, GoBackTree } from "../../shared/timeline.ts";
import type { LogEntry } from "../chats/history.ts";
import type { ChatEvent } from "../chats/types.ts";
import { reachOf } from "../takeback/reach.ts";
import { lineOf, timelineOf } from "./timeline.ts";

type Body = Readonly<Record<string, unknown>>;
interface Deps {
  readonly events: (project: string) => readonly ChatEvent[];
  readonly history: (project: string) => Promise<readonly LogEntry[]>;
  // The project chat's messages of the author's that it can go back to.
  readonly rewindable: (project: string) => Promise<readonly string[]>;
  readonly folder: (project: string) => string | undefined;
}
const ROOT = "root";
const KINDS = [
  "build",
  "look",
  "row",
  "decision",
  "contract",
  "plan",
  "shape",
  "planning",
  "rewind",
];

// Everything the project's chat loses when it goes back to before one of her messages.
function chatTree(events: readonly ChatEvent[], history: readonly LogEntry[], to: string) {
  const place = new Map(events.map((event, index) => [event.id, index]));
  const from = place.get(to) ?? Number.POSITIVE_INFINITY;
  const after = history.filter((entry) => (place.get(entry.id) ?? -1) >= from);
  const tree: Branch[] = [
    { key: ROOT, text: "The project's chat from your message on", parent: null },
  ];
  for (const entry of after) {
    tree.push({ key: entry.id, text: lineOf(entry), parent: ROOT });
    for (const change of entry.changes ?? [])
      tree.push({ key: change.id, text: lineOf(change), parent: entry.id });
  }
  return tree;
}

function goBackOf(body: Body): GoBack {
  const what = body["what"] as Record<string, unknown> | undefined;
  const kind = String(what?.["kind"]);
  if (kind === "chat") return { kind, to: String(what?.["to"]) };
  if (!KINDS.includes(kind)) throw new Error("This cannot be taken back. Reload the page.");
  return what as unknown as TakeBackTarget;
}

export function timelineDesk(deps: Deps) {
  const treeOf = async (project: string, what: GoBack): Promise<GoBackTree> => {
    const events = deps.events(project);
    if (what.kind === "chat") {
      const tree = chatTree(events, await deps.history(project), what.to);
      return { what: tree[0]?.text ?? "", tree, refused: null, keeps: false };
    }
    const found = await reachOf(events, what, deps.folder(project));
    if (what.kind !== "rewind")
      return { what: found.what, tree: found.tree, refused: found.refused, keeps: true };
    const tree: Branch[] = [
      { key: ROOT, text: found.what, parent: null },
      ...found.tree.map((branch) => ({ ...branch, parent: branch.parent ?? ROOT })),
    ];
    return { what: found.what, tree, refused: found.refused, keeps: false };
  };
  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      const project = body["project"] as string;
      switch (operation) {
        case "log-timeline":
          return (async () =>
            timelineOf(
              await deps.history(project),
              deps.events(project),
              await deps.rewindable(project),
            ))();
        case "log-tree":
          return treeOf(project, goBackOf(body));
        default:
          return undefined;
      }
    },
  };
}
