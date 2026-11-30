// Waiting items of the kinds the seed cannot yet produce through the API: a decision to confirm,
// a go, a flag, and the two start items. They live in memory and answer their own operations.
type Item = Record<string, unknown> & { readonly kind: string; readonly project: string };

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const task = (id: string, title: string, step: string) => ({ id, title, step });
const common = { options: [], about: null, task: null, answers: [] };

function initial(): Item[] {
  const glaze = task("k-glaze1", "Glaze stock page", "review");
  const price = task("k-price1", "Price list import", "build");
  const remind = task("k-remind", "Reminder emails", "plan");
  const export_ = task("k-export", "Export of survey sheets", "build");
  return [
    {
      ...common,
      project: "kiln",
      kind: "decision to confirm",
      decision: "d-sample",
      question: "Members book up to four weeks ahead",
      about: { id: "d-sample", title: "Members book up to four weeks ahead" },
      by: "coordinator",
      at: ago(50),
    },
    {
      ...common,
      project: "kiln",
      kind: "go",
      question: "Glaze stock page: review is done, merge it?",
      about: { id: glaze.id, title: glaze.title },
      task: glaze,
      basis: "reported",
      relayed: null,
      by: "reviewer",
      at: ago(26),
      answers: [
        { operation: "go", fields: { project: "kiln", task: glaze.id }, needs: [] },
        { operation: "back", fields: { project: "kiln", task: glaze.id }, needs: ["reason"] },
      ],
    },
    {
      ...common,
      project: "kiln",
      kind: "flag",
      question: "Price list import: third fix round on the build step",
      about: { id: price.id, title: price.title },
      task: price,
      flags: [{ kind: "fix-round", step: "build", round: 3 }],
      basis: "reported",
      relayed: null,
      by: "lodge",
      at: ago(7),
    },
    {
      ...common,
      project: "kiln",
      kind: "start",
      question: "Reminder emails: a session is ready to start on the plan step",
      about: { id: remind.id, title: remind.title },
      task: remind,
      item: "41",
      step: "plan",
      agent: "claude-code",
      starter: "lodge",
      root: remind.id,
      reason: "held",
      by: "lodge",
      at: ago(3),
    },
    {
      ...common,
      project: "tidepool",
      kind: "started",
      question: "Export of survey sheets: a session started without you",
      about: { id: export_.id, title: export_.title },
      task: export_,
      item: "17",
      step: "build",
      agent: "codex",
      starter: "lodge",
      root: export_.id,
      session: "r-sample",
      by: "lodge",
      at: ago(1),
    },
  ];
}

const BRIEF = [
  "Task: Reminder emails (plan step).",
  "Write a plan for emails sent a day before a booked firing.",
  "Read the decisions on bookings first; ask in the task's thread when two of them conflict.",
].join("\n");

function matches(item: Item, body: Record<string, unknown>): boolean {
  if (item.project !== body["project"]) return false;
  const ids = body["ids"];
  const taskId = (item["task"] as { id: string } | null)?.id;
  return (
    (Array.isArray(ids) && ids.includes(item["decision"])) ||
    (body["task"] !== undefined && body["task"] === taskId) ||
    (body["item"] !== undefined && body["item"] === item["item"]) ||
    (body["session"] !== undefined && body["session"] === item["session"])
  );
}

const CLOSING = new Set([
  "confirm",
  "go",
  "back",
  "start-accept",
  "start-dismiss",
  "start-confirm",
  "session-stop",
]);

export function sampleDesk() {
  let items = initial();
  return {
    items: (): readonly Item[] => items,
    // The sample's answer to an operation on one of its items, or undefined when it has none.
    answer(operation: string, body: Record<string, unknown>): unknown {
      const hit = items.find((item) => matches(item, body));
      if (!hit) return undefined;
      if (operation === "launch-read") return { seen: 0, brief: BRIEF };
      if (!CLOSING.has(operation)) return undefined;
      items = items.filter((item) => item !== hit);
      if (operation !== "start-accept") return {};
      items.push({
        ...hit,
        kind: "started",
        session: "r-launch",
        question: `${(hit["task"] as { title: string }).title}: the session you launched is running`,
        at: new Date().toISOString(),
      });
      return { kind: "started", session: "r-launch", machine: "workbench" };
    },
  };
}
