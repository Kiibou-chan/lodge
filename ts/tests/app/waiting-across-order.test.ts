import { expect, test } from "bun:test";
import { type Projects, Role, WaitingKind, waitingAcross } from "#app";

type WaitingItem = Awaited<ReturnType<typeof waitingAcross>>[number];
const owner = new Map([["author", Role.OWNER]]);
function projectsOver(members: ReadonlyMap<string, ReadonlyMap<string, Role>>) {
  const projects: Pick<Projects, "names" | "members"> = {
    names: async () => [...members.keys()],
    members: async (project) => members.get(project) ?? new Map(),
  };
  return projects;
}
test("waiting_across_breaks_ties_by_project_then_kind_then_key", async () => {
  const at = "2026-10-28T10:00:00+01:00";
  const item = (project: string, kind: string, key: string | number) =>
    ({
      project,
      kind,
      ...(kind === WaitingKind.HELD
        ? { held: key }
        : kind === WaitingKind.CONFIRM
          ? { decision: key }
          : kind === WaitingKind.START
            ? { item: key }
            : { thread: key }),
      question: "",
      options: [],
      about: null,
      by: "agent",
      at,
      answers: [],
    }) as unknown as WaitingItem;
  const given = new Map([
    ["beta", [item("beta", WaitingKind.HELD, 1), item("beta", WaitingKind.CONFIRM, "d-aaaaaa")]],
    [
      "alpha",
      [
        item("alpha", WaitingKind.THREAD, "q-bbbbbb"),
        item("alpha", WaitingKind.HELD, 10),
        item("alpha", WaitingKind.START, "10"),
        item("alpha", WaitingKind.START, "9"),
        item("alpha", WaitingKind.THREAD, "q-aaaaaa"),
        item("alpha", WaitingKind.HELD, 2),
      ],
    ],
  ]);
  const items = await waitingAcross(
    projectsOver(
      new Map([
        ["beta", owner],
        ["alpha", owner],
      ]),
    ),
    async (project) => ({ waitingFor: async () => given.get(project) ?? [] }),
    "author",
  );
  expect(
    items.map((i) => [
      i.project,
      i.kind,
      i.kind === WaitingKind.HELD
        ? i.held
        : i.kind === WaitingKind.CONFIRM
          ? i.decision
          : i.kind === WaitingKind.THREAD
            ? i.thread
            : "item" in i
              ? i.item
              : i.task?.id,
    ]),
  ).toEqual([
    ["alpha", WaitingKind.HELD, 2],
    ["alpha", WaitingKind.HELD, 10],
    ["alpha", WaitingKind.START, "9"],
    ["alpha", WaitingKind.START, "10"],
    ["alpha", WaitingKind.THREAD, "q-aaaaaa"],
    ["alpha", WaitingKind.THREAD, "q-bbbbbb"],
    ["beta", WaitingKind.CONFIRM, "d-aaaaaa"],
    ["beta", WaitingKind.HELD, 1],
  ]);
});
