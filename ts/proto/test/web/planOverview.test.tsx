/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { ComponentChild, VNode } from "preact";
import { Link } from "wouter-preact";
import { planningOf } from "../../shared/plans.ts";
import { gardenPlan } from "../shared/garden.ts";
import "./jsx.ts";
import { html as drawn, text } from "./vdom.ts";

Object.assign(globalThis, { location: { pathname: "/" } });
const { StageCards, BuildLine } = await import("../../web/screens/planpage/StageCards.tsx");
const { TallyCards } = await import("../../web/screens/planpage/TallyCards.tsx");
const { cardsOf } = await import("../../web/screens/planpage/cards.ts");
const { decisionsPath } = await import("../../web/screens/planpage/stageLinks.ts");

const html = (node: ComponentChild): string => {
  if (Array.isArray(node)) return node.map(html).join("");
  const vnode = node as VNode<Record<string, unknown>> | null;
  if (vnode === null || typeof vnode !== "object") return drawn(node);
  if (vnode.type === Link)
    return `<a href="${String(vnode.props["href"])}">${html(vnode.props["children"] as ComponentChild)}</a>`;
  const { children, ...props } = vnode.props;
  if (typeof vnode.type === "function")
    return html((vnode.type as (props: unknown) => ComponentChild)(vnode.props));
  const state = props["data-state"] ? ` data-state="${String(props["data-state"])}"` : "";
  return `<${String(vnode.type)}${state}>${html(children as ComponentChild)}</${String(vnode.type)}>`;
};

const read = (made: ReturnType<typeof gardenPlan>) => {
  const planning = planningOf(made.log.events);
  const plan = planning.plans.find((each) => each.of === made.part);
  if (!plan) throw new Error("no plan");
  return { planning, plan, events: made.log.events };
};

describe("the stage cards", () => {
  test("show each stage's number, name, state, figure, chat, and link to its page", () => {
    const { planning, plan, events } = read(gardenPlan());
    const shown = html(
      <StageCards project="garden" of={plan.of} cards={cardsOf(planning, plan, events)} />,
    );
    const words = text(shown);
    for (const each of ["1 Contract", "2 Steps", "3 Shape of the code"])
      expect(words).toContain(each);
    expect(words).toContain("Approved by you");
    expect(words).toContain("Contract chat");
    expect(words).toContain("Open the contract");
    expect(words).toContain("Open the steps");
    expect(words).toContain("Open the shape of the code");
    expect(shown).toContain(`href="/chat/garden/planning/${plan.of}/plan/steps"`);
  });

  test("a stage that waits for her answer is marked for the accent border", () => {
    const made = gardenPlan("shape");
    made.log.put({
      kind: "call",
      by: "session",
      tool: "propose",
      operation: "shape",
      title: "The shape",
      value: made.part,
      text: "Ready.",
    });
    const { planning, plan, events } = read(made);
    const shown = html(
      <StageCards project="garden" of={plan.of} cards={cardsOf(planning, plan, events)} />,
    );
    expect(shown.match(/data-state="waits"/g)).toHaveLength(1);
    expect(text(shown)).toContain("Waits for your answer");
  });

  test("the build and the small cards follow, with a link to each page", () => {
    const { planning, plan } = read(gardenPlan());
    expect(text(html(<BuildLine project="garden" planning={planning} plan={plan} />))).toContain(
      "Build",
    );
    const shown = html(
      <TallyCards
        project="garden"
        of={plan.of}
        talks={{ done: 2, assumed: 3, current: "plan" }}
        decisions={{ decided: 4, open: 1 }}
      />,
    );
    expect(text(shown)).toContain("2 talks done, 3 things assumed for you");
    expect(text(shown)).toContain("4 decisions, 1 open question");
    expect(shown).toContain(`href="/chat/garden/planning/${plan.of}/plan/steps"`);
    expect(shown).toContain(`href="${decisionsPath("garden", plan.of)}"`);
  });
});

describe("the questions and decisions page", () => {
  test("has an address below the plan's, with and without the project", () => {
    expect(decisionsPath("garden", "shelf")).toBe("/chat/garden/planning/shelf/plan/decisions");
    Object.assign(globalThis, { location: { pathname: "/projects/garden/chat" } });
    expect(decisionsPath("garden", "shelf")).toBe("/chat/planning/shelf/plan/decisions");
    Object.assign(globalThis, { location: { pathname: "/" } });
  });
});
