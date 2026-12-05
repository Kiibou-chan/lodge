/** @jsxImportSource preact */
import { describe, expect, test } from "bun:test";
import type { ComponentChild, VNode } from "preact";
import { Link } from "wouter-preact";
import type { Plan } from "../../shared/plans.ts";
import "./jsx.ts";
import { html as drawn, text } from "./vdom.ts";

Object.assign(globalThis, { location: { pathname: "/" } });
const { LoadFailed, NoPlan, NoShape } = await import("../../web/screens/planpage/StepEmpty.tsx");
const { lineHref, rowHref } = await import("../../web/screens/planpage/stageLinks.ts");

// The vdom helper with a link drawn as the anchor it makes, since a link reads the router.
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

const above = {
  of: "shelf",
  name: "Seed shelf",
  steps: [{ id: "tray" }],
} as unknown as Plan;

describe("the empty states of a plan's step pages", () => {
  test("a part that is not started offers the roadmap", () => {
    const shown = html(<NoPlan project="garden" of="shelf" plans={[]} />);
    expect(text(shown)).toContain("Open the roadmap");
    expect(shown).toContain('href="/board/garden"');
  });

  test("a subpart without a plan links to the plan above it and says what starts it", () => {
    const shown = html(<NoPlan project="garden" of="tray" plans={[above]} />);
    expect(text(shown)).toContain("starts once the plan above it has its go");
    expect(text(shown)).toContain("Open the plan of “Seed shelf”");
    expect(shown).toContain('href="/chat/garden/planning/shelf/plan"');
    expect(text(shown)).not.toContain("roadmap");
  });

  test("the shape page before a shape exists says how it starts and links to the plan", () => {
    const shown = html(<NoShape project="garden" of="shelf" />);
    expect(text(shown)).toContain("no shape of the code yet");
    expect(shown).toContain('href="/chat/garden/planning/shelf/plan"');
  });

  test("a page that did not load says what to do", () => {
    const shown = html(<LoadFailed of={{ error: "offline", what: "The contract did not load" }} />);
    expect(text(shown)).toContain("The contract did not load: offline");
    expect(text(shown)).toContain("Reload the page to try again.");
  });
});

describe("links between the pages of a plan's steps", () => {
  test("a contract line's row is on the steps page, a step's line on the contract page", () => {
    expect(rowHref("garden", "shelf", "tray")).toBe(
      "/chat/garden/planning/shelf/plan/steps#row-tray",
    );
    expect(lineHref("garden", "shelf", 2)).toBe("/chat/garden/planning/shelf/plan/contract#line-2");
  });
});
