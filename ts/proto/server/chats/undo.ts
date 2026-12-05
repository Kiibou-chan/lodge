import type { Seeder } from "../seed/agent.ts";
import { decision } from "../seed/drafts.ts";
import { heldOf } from "./entries.ts";
import type { ChatLog } from "./log.ts";
import { standing } from "./standing.ts";
import type { ChatEvent, Fresh } from "./types.ts";

type Call = Extract<ChatEvent, { kind: "call" }>;
type Events = readonly ChatEvent[];
const FIELDS = ["name", "text", "mock"] as const;
const FIELD_WORDS = {
  name: "The name",
  text: "The description",
  mock: "The screen setting",
} as const;
const NO_PLANS = "This prototype cannot drop a plan yet.";

// How a call is undone, or why it is not.
export type Way =
  // This kind of call has no undo.
  | { readonly kind: "none" }
  | { readonly kind: "refused"; readonly why: string }
  // Undone by calls that put back what was there before.
  | { readonly kind: "calls"; readonly calls: readonly Fresh[] }
  // A record is never removed: a new record takes it back.
  | { readonly kind: "record"; readonly record: Extract<Call, { tool: "add" }> }
  | { readonly kind: "rename"; readonly label: string };

// Which calls were undone, each with its undo, and which calls an undo wrote.
export function undos(events: Events) {
  const of = new Map<string, Call>();
  const written = new Set<string>();
  for (const event of events) {
    if (event.kind !== "call" || event.tool !== "undo") continue;
    of.set(event.of, event);
    for (const id of event.with) written.add(id);
  }
  return { of, written };
}

// How one call of a chat is undone as the chat stands now. An undo is refused where a later call
// built on what this one did; what was undone since, and what undid it, does not count as later.
export function wayBack(events: Events, target: ChatEvent): Way {
  if (target.kind !== "call") return { kind: "none" };
  const at = events.indexOf(target);
  const before = standing({ events: events.slice(0, at) });
  const now = standing({ events });
  const { of, written } = undos(events);
  const later = events
    .slice(at + 1)
    .filter(
      (event): event is Call =>
        event.kind === "call" && !of.has(event.id) && !written.has(event.id),
    );
  const person = { kind: "call", by: "person" } as const;
  const named = (id: string) =>
    `“${[now, before].flatMap((each) => each.parts).find((part) => part.id === id)?.name ?? ""}”`;
  const added = (record: string | undefined) =>
    events.find(
      (event): event is Extract<Call, { tool: "add" }> =>
        event.kind === "call" && event.tool === "add" && event.record === record,
    );
  const refused = (why: string): Way => ({ kind: "refused", why });
  const calls = (...made: Fresh[]): Way => ({ kind: "calls", calls: made });
  const again = (what: string) => refused(`${what} again later. Undo that change first.`);

  // Whether the project was given another name after the target.
  const renamed = () =>
    later.some(
      (event) =>
        event.tool === "rename" ||
        (event.tool === "answer" &&
          event.accept &&
          events.some(
            (each) =>
              each.id === event.proposal &&
              each.kind === "call" &&
              each.tool === "propose" &&
              each.operation === "project-rename",
          )),
    );
  const RENAMED = again("The project was renamed");

  switch (target.tool) {
    case "rename":
      return renamed() ? RENAMED : { kind: "rename", label: target.before };
    case "part": {
      const id = target.id;
      if (!now.parts.some((part) => part.id === id)) return { kind: "none" };
      if (later.some((event) => event.tool === "part-plan" && event.part === id))
        return refused(`Part ${named(id)} has a plan. ${NO_PLANS}`);
      const built = later.some(
        (event) =>
          (event.tool === "part-edit" ||
            event.tool === "part-set" ||
            event.tool === "place" ||
            event.tool === "todo" ||
            event.tool === "add" ||
            event.tool === "open-point") &&
          event.part === id,
      );
      if (built)
        return refused(
          `Part ${named(id)} was changed after it was added. Undo those changes first.`,
        );
      return calls({ ...person, tool: "parts-withdraw", parts: [id] });
    }
    case "part-edit": {
      const was = before.parts.find((part) => part.id === target.part);
      const is = now.parts.find((part) => part.id === target.part);
      if (!was || !is) return { kind: "none" };
      const old = { name: was.name, text: was.text, mock: was.mock === true };
      const changed = FIELDS.filter(
        (field) => target[field] !== undefined && target[field] !== old[field],
      );
      if (changed.length === 0) return { kind: "none" };
      const moved = changed.find((field) => (is[field] ?? false) !== target[field]);
      if (moved) return again(`${FIELD_WORDS[moved]} of part ${named(target.part)} was changed`);
      return calls({
        ...person,
        tool: "part-edit",
        part: target.part,
        ...Object.fromEntries(changed.map((field) => [field, old[field]])),
      });
    }
    case "place": {
      const moved = later.find(
        (event) =>
          event.tool === "place" && event.items.some((item) => target.items.includes(item)),
      );
      if (moved?.tool === "place") {
        const item = moved.items.find((each) => target.items.includes(each));
        const point = events.find((event) => event.id === item);
        const title =
          added(item)?.title ??
          (point?.kind === "call" && point.tool === "open-point" ? point.text : "");
        return refused(`“${title}” was moved again later. Undo that move first.`);
      }
      const from = new Map<string | null, string[]>();
      for (const item of target.items) {
        const part = before.ofRecord.get(item) ?? before.ofPoint.get(item) ?? null;
        from.set(part, [...(from.get(part) ?? []), item]);
      }
      return calls(
        ...[...from].map(([part, items]) => ({ ...person, tool: "place", items, part }) as const),
      );
    }
    case "part-move": {
      if (later.some((event) => event.tool === "part-move" && event.part === target.part))
        return again(`Part ${named(target.part)} was moved`);
      const order = before.parts.map((part) => part.id);
      const next = order[order.indexOf(target.part) + 1];
      const there = next !== undefined && now.parts.some((part) => part.id === next);
      return calls({
        ...person,
        tool: "part-move",
        part: target.part,
        before: there ? next : null,
      });
    }
    case "part-set": {
      const was = before.parts.find((part) => part.id === target.part)?.state;
      if (was === undefined || was === "proposed") return { kind: "none" };
      if (later.some((event) => event.tool === "part-set" && event.part === target.part))
        return again(`Part ${named(target.part)} was changed`);
      return calls({ ...person, tool: "part-set", part: target.part, state: was });
    }
    case "part-plan":
      return refused(NO_PLANS);
    case "todo-done":
      if (later.some((event) => event.tool === "todo-done" && event.todo === target.todo))
        return again("This to-do was ticked or unticked");
      return calls({ ...person, tool: "todo-done", todo: target.todo, done: !target.done });
    case "add": {
      const earlier = added(target.replaces);
      if (earlier)
        return refused(
          `This record replaced “${earlier.title}”. This prototype cannot bring an earlier record back yet.`,
        );
      if (target.extends !== undefined)
        return refused(
          "This record took over an entry of an earlier record. This prototype cannot bring the earlier wording back yet.",
        );
      const keys = new Set(heldOf(target).map((held) => held.key));
      const built = later.find(
        (event) =>
          event.tool === "add" &&
          [event.extends, ...(event.merges ?? [])].some(
            (key) => key !== undefined && keys.has(key),
          ),
      );
      if (built?.tool === "add")
        return refused(
          `A later record, “${built.title}”, builds on this one. Undo that record first.`,
        );
      const next = later.find((event) => event.tool === "add" && event.replaces === target.record);
      if (next?.tool === "add")
        return refused(
          `A later record, “${next.title}”, replaces this one. Undo that record first.`,
        );
      return { kind: "record", record: target };
    }
    case "answer": {
      const proposal = events.find((event) => event.id === target.proposal);
      if (!target.accept || proposal?.kind !== "call" || proposal.tool !== "propose")
        return { kind: "none" };
      if (proposal.operation === "task-new") return refused(NO_PLANS);
      if (proposal.operation !== "roadmap" && proposal.operation !== "project-rename")
        return { kind: "none" };
      if (proposal.operation === "project-rename") {
        if (target.before === undefined) return { kind: "none" };
        return renamed() ? RENAMED : { kind: "rename", label: target.before };
      }
      const asked = before.askedBy.get(target.proposal) ?? [];
      const planned = events.find(
        (event): event is Extract<Call, { tool: "part-plan" }> =>
          event.kind === "call" && event.tool === "part-plan" && asked.includes(event.part),
      );
      if (planned)
        return refused(
          `Part ${named(planned.part)} has a plan. A roadmap with a planned part stays accepted.`,
        );
      // A part she parked or dropped since stays where she put it.
      const parts = asked.filter((id) => now.parts.find((part) => part.id === id)?.state === "on");
      return calls({ ...person, tool: "reopen", proposal: target.proposal, parts });
    }
    default:
      return { kind: "none" };
  }
}

// How a taking back is worded: the title of the record that does it, and what the person's
// confirmation of it carries as her words.
interface Wording {
  readonly title: (title: string) => string;
  readonly why: string;
}
const UNDONE: Wording = {
  title: (title) => `Undone: ${title}`,
  why: "Undone in the project's log.",
};

// Takes a record back: writes a decision that replaces it and retires the entry it made, confirms
// it as the person, whose click asked for it, and notes it in the chat. Answers with the chat's
// call.
export async function takeBack(
  seeder: Seeder,
  log: ChatLog,
  record: Extract<Call, { tool: "add" }>,
  wording: Wording = UNDONE,
) {
  const title = wording.title(record.title);
  const made = await seeder.add(
    decision(
      {
        title,
        changes: heldOf(record).map(({ entry }) => ({ entry, action: "retire" })),
        replaces: [record.record],
      },
      `“${record.title}” no longer applies. No record replaces it.`,
      wording.why,
    ),
  );
  await seeder.confirm(made, wording.why);
  return log.put({
    kind: "call",
    by: "person",
    tool: "add",
    record: made,
    entry: record.entry,
    replaces: record.record,
    title,
    area: record.area,
    basis: "said",
  });
}
