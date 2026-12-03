import type { Area, Decided } from "../../api/records.ts";
import { sentence } from "../../parts/sentence.ts";
import { openFlags } from "./flags.ts";
import { holderOf } from "./groups.ts";

// The decisions that are read together.
export interface DecisionGroup {
  // What the group's page is addressed by; never the ID of a record.
  readonly key: string;
  // The heading the group stands under in the list, where it has one.
  readonly section: string | null;
  readonly title: string;
  // The task the group is named after, where its title is the task's.
  readonly task?: string;
  readonly intro: string;
  readonly rows: readonly Decided[];
}
const PRODUCT = "About the product";
const BUILD = "About the build";
export const isDecisionGroupKey = (id: string) => id.startsWith("g.");
const slug = (text: string) => text.replace(/[^0-9A-Za-z]+/gu, "-");
// A plan's file without its folders and its ending; the ID of a task stays as it is.
const stem = (task: string) => task.replace(/^.*\//u, "").replace(/\.[a-z]+$/u, "");
const isId = (task: string) => /^k-[0-9a-z]{6}$/u.test(task);

// A project's decisions in the groups a person looks for them in: what waits for her, what she
// decided, what agents decided about the product by the area it changed, what they decided while
// building by the task, and what no longer holds. A decision that only confirms another is not a
// row of its own.
export function decisionGroupsOf(
  decisions: readonly Decided[],
  areas: readonly Area[],
  me: string | null,
): DecisionGroup[] {
  const rows = decisions.filter((each) => each.confirms === null);
  const current = rows.filter((each) => each.status === "current");
  const agents = current.filter((each) => each.decidedBy !== me);
  const product = agents.filter((each) => each.scope !== "process");
  const build = agents.filter((each) => each.scope === "process");
  const areaOf = new Map(
    areas.flatMap((area) => area.placed.map(({ entry }) => [entry.id, area.name] as const)),
  );
  const inArea = (each: Decided, area: string) =>
    each.entries.some((entry) => areaOf.get(entry) === area);
  const tasks = [...new Set(build.flatMap((each) => each.task ?? []))];
  return [
    {
      key: "g.waiting",
      section: null,
      title: "Waiting for you",
      intro: "Decisions that take effect once you confirm them.",
      rows: current.filter((each) => openFlags(each).length > 0),
    },
    {
      key: "g.yours",
      section: null,
      title: "Yours",
      intro: "Decisions you made by writing them or by answering an agent.",
      rows: current.filter((each) => each.decidedBy === me),
    },
    ...areas.map((area) => ({
      key: `g.a.${area.name}`,
      section: PRODUCT,
      title: area.title,
      intro: "Decisions by agents that made or changed entries of this area.",
      rows: product.filter((each) => inArea(each, area.name)),
    })),
    {
      key: "g.a",
      section: PRODUCT,
      title: "No entry",
      intro: "Decisions by agents about the product that changed no specification entry.",
      rows: product.filter((each) => !each.entries.some((entry) => areaOf.has(entry))),
    },
    ...tasks.map((task) => ({
      key: `g.t.${slug(task)}`,
      section: BUILD,
      title: stem(task),
      ...(isId(task) ? { task } : {}),
      intro: "Decisions agents made while they worked on this.",
      rows: build.filter((each) => each.task === task),
    })),
    {
      key: "g.t",
      section: BUILD,
      title: "No task",
      intro: "Decisions agents made about the build outside any task.",
      rows: build.filter((each) => each.task === null),
    },
    {
      key: "g.gone",
      section: null,
      title: "No longer in effect",
      intro: "Decisions that a later decision replaced, or that were withdrawn.",
      rows: rows.filter((each) => each.status !== "current"),
    },
  ].filter((group) => group.rows.length > 0);
}

export const decisionGroupOf = (groups: readonly DecisionGroup[], id: string, last: string) =>
  holderOf(groups, last, (group) => group.rows.some((row) => row.id === id));

// How many different decisions a section's groups hold.
export const decisionsIn = (groups: readonly DecisionGroup[]) =>
  new Set(groups.flatMap((group) => group.rows.map((row) => row.id))).size;

interface Standing {
  readonly text: string;
  readonly tone: "go" | "held" | "question";
}
// How far a decision stands for the person reading: hers, confirmed, asking, or not confirmed.
// Nothing for a decision of an agent that asks for no confirmation.
export function standingOf(
  decision: Decided,
  all: readonly Decided[],
  me: string | null,
): Standing | null {
  if (decision.status !== "current") return { text: sentence(decision.status), tone: "question" };
  if (decision.decidedBy === me) return { text: "Yours", tone: "go" };
  const asks = openFlags(decision);
  if (asks.length > 0)
    return {
      text: sentence(asks.join(" · ").replaceAll(`awaiting ${me}`, "waiting for you")),
      tone: "held",
    };
  const confirmer = all.find((each) => each.id === decision.confirmedBy)?.decidedBy;
  if (confirmer !== undefined)
    return {
      text: confirmer === me ? "Confirmed by you" : `Confirmed by ${confirmer}`,
      tone: "go",
    };
  return decision.confirmable ? { text: "Not confirmed", tone: "question" } : null;
}
