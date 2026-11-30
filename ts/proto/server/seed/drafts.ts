import { stringify } from "yaml";

type Head = Readonly<Record<string, unknown>>;
const doc = (head: Head, body: string) => `---\n${stringify(head)}---\n\n${body}\n`;

export type Draft = readonly [name: string, text: string];
interface DecisionHead {
  readonly title: string;
  readonly scope?: "product" | "process";
  readonly by?: string;
  readonly changes?: readonly { readonly entry: string; readonly action: string }[];
  readonly replaces?: readonly string[];
  readonly narrows?: readonly string[];
  // The task the decision was made in.
  readonly workItem?: string;
  readonly quote?: { readonly text: string; readonly where: string; readonly when: string };
}
export function decision(head: DecisionHead, statement: string, reasoning: string): Draft {
  const { by, scope, workItem, ...rest } = head;
  return [
    "decision.md",
    doc(
      {
        kind: "decision",
        scope: scope ?? "product",
        decided_by: by ?? "coordinator",
        ...(workItem ? { work_item: workItem } : {}),
        ...rest,
      },
      `${statement}\n\n## Reasoning\n\n${reasoning}`,
    ),
  ];
}
export function entry(
  id: string,
  area: string,
  title: string,
  text: string,
  more: { readonly restsOn?: readonly string[]; readonly base?: string } = {},
): Draft {
  const head = {
    kind: "spec",
    id,
    area,
    title,
    ...(more.restsOn ? { rests_on: more.restsOn } : {}),
    ...(more.base ? { base: more.base } : {}),
  };
  return [`${id}.md`, doc(head, text)];
}
export function area(name: string, title: string, intro: string, order: readonly string[]): Draft {
  return [`area-${name}.md`, doc({ kind: "area", name, title, order }, intro)];
}
