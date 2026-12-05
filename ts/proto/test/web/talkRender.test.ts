import { describe, expect, test } from "bun:test";
import type { VNode } from "preact";
import type { ChatEvent } from "../../web/api/chat.ts";
import { type TalkLine as Line, talkLines } from "../../web/screens/chat/talkLines.ts";
import "./preactTsx.ts";

const { exchangeHeading } = await import("../../web/screens/chat/ExchangeHeading.tsx");
const { TalkLine } = await import("../../web/screens/chat/TalkLine.tsx");

const place = { of: "shelf", task: "contract" } as const;
const call = (id: string, rest: Record<string, unknown>) =>
  ({
    id,
    by: "session",
    kind: "call",
    at: "2026-01-01",
    ...place,
    ...rest,
  }) as unknown as ChatEvent;
const read = (events: readonly ChatEvent[]): Line[] => {
  const talks = talkLines();
  return events.flatMap((event) => talks.take(event) ?? []);
};
const parts = new Map<string, string>();
const draw = (line: Line) =>
  TalkLine({ project: "garden", line, parts, onChanged: () => {} }) as VNode;

// Every vnode of a tree, with the pure components of the talk drawn into their elements.
function walk(node: unknown, found: VNode[] = []): VNode[] {
  if (Array.isArray(node)) for (const each of node) walk(each, found);
  else if (node !== null && typeof node === "object" && "props" in node) {
    const vnode = node as VNode<{ children?: unknown; line?: unknown }>;
    found.push(vnode);
    if (typeof vnode.type === "function" && vnode.type.name === "TalkTurn")
      walk((vnode.type as (props: unknown) => unknown)(vnode.props), found);
    else walk(vnode.props.children, found);
  }
  return found;
}
const classes = (nodes: VNode[]) =>
  nodes.map((node) => String((node.props as { class?: string }).class ?? ""));
const textsOf = (nodes: VNode[]) =>
  nodes.flatMap((node) => {
    const { text } = node.props as { text?: unknown };
    return typeof text === "string" ? [text] : [];
  });

describe("a plan's talk drawn in the chat", () => {
  const long = `${"A long message. ".repeat(30)}The end.`;
  test("a message over 320 characters is shown in full, with no way to show more", () => {
    const lines = read([call("s1", { tool: "talk-say", text: long, toAsk: [], about: "Labels" })]);
    const line = lines.find((each) => each.what === "say");
    if (!line) throw new Error("no say");
    const nodes = walk(draw(line));
    expect(long.length).toBeGreaterThan(320);
    expect(textsOf(nodes)).toContain(long);
    expect(classes(nodes).some((each) => each.includes("talk-more"))).toBe(false);
    expect(nodes.some((node) => node.type === "button")).toBe(false);
  });
  test("a say has its heading, from what it names", () => {
    const lines = read([call("s1", { tool: "talk-say", text: long, toAsk: [], about: "Labels" })]);
    const line = lines.find((each) => each.what === "say");
    if (!line) throw new Error("no say");
    const nodes = walk(draw(line));
    const heading = nodes.find(
      (node) => typeof node.type === "function" && "exchange" in node.props,
    );
    expect(heading?.props).toMatchObject({ exchange: 1, about: "Labels" });
    expect(exchangeHeading(1, "Labels", parts, () => null)).toBe("Exchange 1 · Labels");
  });
  test.each(["talk-check", "talk-missed"])("%s opens to every finding", (tool) => {
    const findings = ["First finding.", "Second `code` finding.", "Third finding."];
    const lines = read([call("c1", { tool, findings })]);
    const line = lines.find((each) => each.what === "check" || each.what === "missed");
    if (!line) throw new Error("no check");
    const nodes = walk(draw(line));
    expect(nodes.filter((node) => node.type === "li")).toHaveLength(3);
    expect(textsOf(nodes)).toEqual(findings);
  });
});

describe("the heading of an exchange", () => {
  test("says part names and titles for IDs, then cuts at 60 characters", () => {
    const names = new Map([["c-001", "Seed shelf"]]);
    const title = (id: string) => (id === "d-abc123" ? "Label colours" : null);
    expect(exchangeHeading(2, "c-001 and d-abc123", names, title)).toBe(
      "Exchange 2 · “Seed shelf” and Label colours",
    );
    const cut = exchangeHeading(3, "word ".repeat(30), names, title);
    expect(cut.endsWith("…")).toBe(true);
    expect(cut.length).toBeLessThanOrEqual("Exchange 3 · ".length + 61);
  });
});
