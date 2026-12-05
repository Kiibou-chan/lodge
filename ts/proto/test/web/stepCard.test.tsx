/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import type { ComponentChild, VNode } from "preact";
import { Link } from "wouter-preact";
import type { Step } from "../../shared/plans.ts";
import "./jsx.ts";
import { html as drawn, text } from "./vdom.ts";

Object.assign(globalThis, { location: { pathname: "/" } });
const { StepCardView } = await import("../../web/screens/planpage/StepCard.tsx");

const html = (node: ComponentChild): string => {
  if (Array.isArray(node)) return node.map(html).join("");
  const vnode = node as VNode<Record<string, unknown>> | null;
  if (vnode === null || typeof vnode !== "object") return drawn(node);
  if (vnode.type === Link)
    return `<a href="${String(vnode.props["href"])}">${html(vnode.props["children"] as ComponentChild)}</a>`;
  const { children } = vnode.props;
  if (typeof vnode.type === "function")
    return html((vnode.type as (props: unknown) => ComponentChild)(vnode.props));
  return `<${String(vnode.type)}>${html(children as ComponentChild)}</${String(vnode.type)}>`;
};

const step = {
  id: "tray",
  name: "Seed tray",
  text: "Builds the tray that holds the seeds.",
  shows: "A seed can be put in and taken out.",
  sub: false,
  state: "draft",
  task: null,
  runs: [],
  notes: [],
  lines: [{ line: 2 }, { line: 5, part: "the lid" }],
  needs: [],
} as unknown as Step;
const card = (picked: number | null) =>
  html(
    <StepCardView
      project="garden"
      of="shelf"
      step={step}
      number={4}
      chip={{ text: "Proposed", tone: "question" }}
      needs={["Seed shelf built", "Its contract"]}
      standIn={["Watering"]}
      subPlan={false}
      running={null}
      picked={picked}
      onPick={() => {}}
      outside={<p>Of “Watering” it needs its contract</p>}
      say={<button type="button">Say something about this</button>}
    />,
  );

describe("a step as a card", () => {
  const shown = text(card(null));

  test.each([
    "4",
    "Seed tray",
    "Proposed",
    "Builds the tray that holds the seeds.",
    "Done when: A seed can be put in and taken out.",
    "Needs Seed shelf built and Its contract",
    "only: the lid",
    "Built against a stand-in",
    "Of “Watering” it needs its contract",
    "Say something about this",
  ])("holds %s", (words) => {
    expect(shown).toContain(words);
  });

  test("marks what works on each of its lines", () => {
    expect(shown.match(/Mark what works on this line/g)).toHaveLength(2);
    expect(text(card(5))).toContain("Remove the marks");
  });

  test("the steps' list under the map is gone", () => {
    const section = readFileSync(
      new URL("../../web/screens/planpage/RowsSection.tsx", import.meta.url),
      "utf8",
    );
    expect(section).not.toContain("<ol");
    expect(section).not.toContain("Row ");
  });
});
