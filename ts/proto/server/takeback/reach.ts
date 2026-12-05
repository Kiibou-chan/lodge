// How far a taking back reaches: the thing the author named, what was built on it, the events that
// go with them, and the branches that are set back.
import { buildThread } from "../../shared/building.ts";
import { isCall, type TakeBackTarget } from "../../shared/planCalls.ts";
import { planningOf } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import type { Branch } from "../../shared/timeline.ts";
import { parentOf } from "../builds/git.ts";
import type { ChatEvent } from "../chats/types.ts";
import { keyOf, type Thing, thingsIn } from "./things.ts";

export interface Reach {
  // What the author named, and what else goes with it, in words.
  readonly what: string;
  readonly also: readonly string[];
  // The same as a tree: what was named, and each thing under the one it was built on.
  readonly tree: readonly Branch[];
  // The plan it is in or of.
  readonly plan: string;
  readonly events: readonly string[];
  readonly branches: readonly { part: string; branch: string; to: string }[];
  // The steps whose building is taken back, the parts whose builders stop, and the plans whose
  // chats are concerned.
  readonly steps: readonly string[];
  readonly parts: readonly string[];
  readonly threads: readonly string[];
  // Why it cannot be taken back; null where it can.
  readonly refused: string | null;
}

type Built = Extract<ChatEvent, { tool: "built" }>;
const TAKING = ["take-back", "bring-back", "discard"];
const quoted = (text: string) => `“${text}”`;

// What a planning chat's rewind takes back: her entry and everything of that chat after it, and
// the building of every row it named or gave the go.
function rewound(shown: readonly ChatEvent[], thread: string, from: string) {
  const at = shown.findIndex((event) => event.id === from);
  const own = at < 0 ? [] : shown.slice(at).filter((event) => event.thread === thread);
  const proposals = new Map(
    shown.flatMap((event) => (isCall(event, "propose") ? [[event.id, event] as const] : [])),
  );
  const rows = (of: string) =>
    shown.flatMap((event) =>
      isCall(event, "step") && (event.under ?? event.part) === of ? [event.id] : [],
    );
  const seeds = own.flatMap((event): Thing[] => {
    if (isCall(event, "step")) return [{ kind: "row", step: event.id }];
    if (!isCall(event, "answer")) return [];
    const asked = proposals.get(event.proposal);
    if (asked?.operation !== "plan" && asked?.operation !== "shape") return [];
    return rows(asked.value).map((step): Thing => ({ kind: "build", step }));
  });
  return { events: own.map((event) => event.id), seeds };
}

export async function reachOf(
  events: readonly ChatEvent[],
  target: TakeBackTarget,
  folder: string | undefined,
  parent = parentOf,
): Promise<Reach> {
  const shown = visible(events);
  const planning = planningOf(events);
  const { partsOf, rows } = thingsIn(shown, planning);
  const name = (id: string) => quoted(planning.names.get(id) ?? id);
  const words = (thing: Thing) => {
    switch (thing.kind) {
      case "build":
        return `The building of ${name(thing.step)}`;
      case "look":
        return `Your look at ${name(thing.step)}`;
      case "row":
        return `The ${rows.get(thing.step)?.sub ? "subpart" : "step"} ${name(thing.step)}`;
      case "decision": {
        const decided = shown.find((event) => event.id === thing.decision);
        return `The decision ${quoted(decided && isCall(decided, "decide") ? decided.text : "")}`;
      }
      case "planning":
        return `The planning of ${name(thing.of)}, with its chat`;
      default:
        return `The ${thing.kind === "shape" ? "shape of the code" : thing.kind} of ${name(thing.of)}`;
    }
  };
  const hidden = new Set<string>();
  const also: string[] = [];
  const tree: Branch[] = [];
  const under = new Map<string, string | null>();
  const done = new Set<string>();
  const threads = new Set<string>();
  const first = target.kind === "rewind" ? rewound(shown, target.thread, target.from) : null;
  for (const id of first?.events ?? []) hidden.add(id);
  if (target.kind === "rewind") threads.add(target.thread);
  const queue: Thing[] = target.kind === "rewind" ? [...(first?.seeds ?? [])] : [target];
  for (let thing = queue.shift(); thing !== undefined; thing = queue.shift()) {
    const key = keyOf(thing);
    if (done.has(key)) continue;
    done.add(key);
    const { events: own, more } = partsOf(thing);
    if (own.length > 0 && thing !== target) also.push(words(thing));
    // A thing with nothing of its own hands what is built on it to the thing above it.
    const parent = under.get(key) ?? null;
    const named = thing === target || own.length > 0;
    if (named) tree.push({ key, text: words(thing), parent });
    for (const each of more)
      if (!under.has(keyOf(each))) under.set(keyOf(each), named ? key : parent);
    for (const id of own) hidden.add(id);
    if ("of" in thing) {
      threads.add(thing.of);
      threads.add(buildThread(thing.of));
    }
    queue.push(...more);
  }
  // What answers, edits, or builds on something taken back goes with it. A taking back itself
  // stays, so that what it hides stays hidden.
  for (const event of shown) {
    if (event.kind !== "call") continue;
    if (TAKING.includes(event.tool)) {
      hidden.delete(event.id);
      continue;
    }
    const on = "proposal" in event ? event.proposal : "decision" in event ? event.decision : null;
    const step = event.tool !== "step" && "step" in event ? event.step : null;
    if ((on !== null && hidden.has(on)) || (step !== null && hidden.has(step)))
      hidden.add(event.id);
  }
  const taken = shown.filter((event) => hidden.has(event.id));
  const commits = taken.filter(
    (event): event is Built & { commit: string; branch: string } =>
      isCall(event, "built") && event.commit !== undefined && event.branch !== undefined,
  );
  const branches = new Map<string, { part: string; branch: string; commit: string }>();
  for (const each of commits)
    if (!branches.has(each.branch))
      branches.set(each.branch, {
        part: rows.get(each.step)?.part ?? "",
        branch: each.branch,
        commit: each.commit,
      });
  const merges = shown.filter((event) => isCall(event, "merge") && branches.has(event.branch));
  const merged = merges.find((event) => isCall(event, "merge") && event.outcome === "merged");
  // A merge that stopped was of commits that are set back, so it goes with them.
  for (const each of merges) hidden.add(each.id);
  const refused =
    merged && isCall(merged, "merge")
      ? `${name(merged.part)} was merged into the folder's branch. Taking back what was merged is not built yet.`
      : hidden.size === 0
        ? "There is nothing to take back here. Reload the page."
        : folder === undefined && branches.size > 0
          ? "This project has no folder, so its branches cannot be set back."
          : null;
  const decided = shown.find((event) => "decision" in target && event.id === target.decision);
  const steps = [
    ...new Set(taken.flatMap((event) => (isCall(event, "build") ? [event.step] : []))),
  ];
  return {
    what: target.kind === "rewind" ? "This chat from your entry on" : words(target),
    plan:
      target.kind === "rewind"
        ? target.thread
        : "step" in target
          ? (rows.get(target.step)?.under ?? "")
          : "of" in target
            ? target.of
            : decided && isCall(decided, "decide")
              ? decided.of
              : "",
    also,
    tree,
    events: [...hidden],
    branches:
      refused !== null || folder === undefined
        ? []
        : await Promise.all(
            [...branches.values()].map(async ({ part, branch, commit }) => ({
              part,
              branch,
              to: await parent(folder, commit),
            })),
          ),
    steps,
    parts: [
      ...new Set([
        ...steps.map((step) => rows.get(step)?.part ?? ""),
        ...[...branches.values()].map((each) => each.part),
      ]),
    ],
    threads: [...threads],
    refused,
  };
}
