/** @jsxImportSource preact */
import { describe, expect, mock, test } from "bun:test";
import type { ComponentChild, VNode } from "preact";
import { Link } from "wouter-preact";
import type { Plan, Planning, Step } from "../../shared/plans.ts";
import "./jsx.ts";
import { html as drawn, text } from "./vdom.ts";

Object.assign(globalThis, { location: { pathname: "/" } });
// Hooks drawn once, outside a page: state stays at its start, effects do not run, context is empty.
const realHooks = await import("preact/hooks");
mock.module("preact/hooks", () => ({
  ...realHooks,
  useState: (start: unknown) => [typeof start === "function" ? start() : start, () => {}],
  useRef: () => ({ current: null }),
  useMemo: (make: () => unknown) => make(),
  useContext: () => ({ refs: [], put: () => {}, has: () => false }),
  useEffect: () => {},
  useLayoutEffect: () => {},
}));
const { StepCardView, StepCardBody } = await import("../../web/screens/planpage/StepCard.tsx");

const { StepLanes } = await import("../../web/screens/planpage/StepLanes.tsx");

const html = (node: ComponentChild): string => {
  if (Array.isArray(node)) return node.map(html).join("");
  const vnode = node as VNode<Record<string, unknown>> | null;
  if (vnode === null || typeof vnode !== "object") return drawn(node);
  if (vnode.type === Link)
    return `<a href="${String(vnode.props["href"])}">${html(vnode.props["children"] as ComponentChild)}</a>`;
  const { children } = vnode.props;
  if (typeof vnode.type === "function")
    return html((vnode.type as (props: unknown) => ComponentChild)(vnode.props));
  const mark = vnode.props["data-step"] ? ` data-step="${String(vnode.props["data-step"])}"` : "";
  return `<${String(vnode.type)}${mark}>${html(children as ComponentChild)}</${String(vnode.type)}>`;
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
});

const nameOf = (id: string) => ({ ...step, id, name: `Step named ${id}` }) as unknown as Step;
const linked = (id: string, on: readonly string[]) =>
  ({
    ...nameOf(id),
    needs: on.map((each) => ({ on: each, of: "built" })),
    lines: [{ line: 1 }],
  }) as unknown as Step;
const planning = {
  plans: [],
  names: new Map([["watering", "Watering"]]),
  holds: () => ({ plan: [], shape: [], build: [] }),
} as unknown as Planning;
const nine = {
  of: "shelf",
  needs: [],
  leaves: [],
  steps: [
    linked("s1", []),
    linked("s2", []),
    linked("s3", ["s1"]),
    linked("s4", ["s3"]),
    linked("s5", ["s3"]),
    linked("s6", ["s3"]),
    linked("s7", ["s4", "s5"]),
    linked("s8", ["s2"]),
    linked("s9", ["s3", "s4", "s6"]),
  ],
} as unknown as Plan;
const props = {
  project: "garden",
  planning,
  plan: nine,
  building: null,
  trail: null,
  onPick: () => {},
  onChanged: () => {},
};

describe("the steps as the map draws them", () => {
  const drawnSteps = html(<StepLanes {...props} />);

  test("nine steps are nine cards, and nothing else lists them", () => {
    expect(drawnSteps.match(/<li data-step="s\d">/g)).toHaveLength(9);
    expect(drawnSteps.match(/<ol/g)).toHaveLength(1);
    expect(drawnSteps.match(/Step named s\d/g)).toHaveLength(9);
  });

  test("a step card made from the plan holds what the card says of its needs and its say", () => {
    const body = text(
      html(
        <StepCardBody
          {...props}
          step={
            {
              ...linked("s2", ["watering"]),
              needs: [{ on: "watering", of: "contract" }],
            } as unknown as Step
          }
          number={2}
        />,
      ),
    );
    expect(body).toContain("Of “Watering” it needs");
    expect(body).toContain("Say something about this");
    expect(body).toContain("Mark what works on this line");
  });
});
