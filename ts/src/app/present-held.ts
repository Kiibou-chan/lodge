import { parseDraft, type Quote, recordFromDraft } from "#core";
import type { HeldState } from "./act-model.ts";
import type { Held } from "./ports.ts";

type PresentedDraft =
  | { readonly name: string; readonly problem: string; readonly text: string }
  | {
      readonly name: string;
      readonly text: string;
      readonly kind: "decision";
      readonly title: string;
      readonly statement: string;
      readonly quote: Quote | null;
    }
  | {
      readonly name: string;
      readonly text: string;
      readonly kind: "spec";
      readonly title: string;
      readonly statement: string;
    }
  | {
      readonly name: string;
      readonly text: string;
      readonly kind: "area";
      readonly title: string;
      readonly intro: string;
    };
interface PresentedCommon {
  readonly seq: number;
  readonly at: string;
  readonly by: string;
}
type PresentedHeld =
  | (PresentedCommon & {
      readonly kind: "message";
      readonly operation: string;
      readonly ref: string;
      readonly raises: string | null;
      readonly text: string | null;
      readonly where: string;
      readonly when: string;
    })
  | (PresentedCommon & {
      readonly kind: "act";
      readonly act: string;
      readonly project: string;
      readonly person: string;
      readonly task: string | null;
      readonly words: string;
      readonly where: string;
      readonly when: string | null;
      readonly state: HeldState;
      readonly status: string;
      // The applied effect; for an act not yet applied, before is null and after its payload.
      readonly before: unknown;
      readonly after: unknown;
      // Why a flagged act can no longer be reversed, or null.
      readonly reversible: string | null;
    })
  | (PresentedCommon & {
      readonly kind: "add";
      readonly drafts: readonly PresentedDraft[];
      readonly attachments: readonly { readonly name: string; readonly text: string }[];
    });

function heldDraft(name: string, text: string, at: string): PresentedDraft {
  const draft = parseDraft(name, text);
  if (draft.kind === "problem") return { name, problem: draft.message, text };
  const ownId = draft.header.get("id"),
    ownArea = draft.header.get("area");
  const id =
    typeof ownId === "string" ? ownId : draft.kind === "decision" ? "d-000000" : "s-000000";
  const area = draft.kind === "spec" ? (typeof ownArea === "string" ? ownArea : "held") : null;
  const record = recordFromDraft(draft, id, at, area);
  switch (record.kind) {
    case "problem":
      return { name, problem: record.message, text };
    case "decision":
      return {
        name,
        text,
        kind: record.kind,
        title: record.title,
        statement: record.statement,
        quote: record.quote,
      };
    case "spec":
      return { name, text, kind: record.kind, title: record.title, statement: record.statement };
    case "area":
      return { name, text, kind: record.kind, title: record.title, intro: record.intro };
  }
}
// A held act's state in words: an open act is not applied, a flagged one is done.
function actStatus(state: HeldState, person: string): string {
  if (state === "open") return `held and not applied until ${person} approves`;
  return state === "flagged" ? "done and not yet confirmed" : state;
}
export function presentHeld(h: Held, reversible: string | null = null): PresentedHeld {
  const common = { seq: h.seq, at: h.at, by: h.by };
  if (h.kind === "act")
    return {
      ...common,
      kind: h.kind,
      act: h.act,
      project: h.project,
      person: h.person,
      task: h.task,
      words: h.words,
      where: h.where,
      when: h.when,
      state: h.state,
      status:
        actStatus(h.state, h.person) +
        (h.act === "message" && h.state === "flagged"
          ? ". Reverse writes a withdrawal message; sessions that read the earlier message are not undone."
          : ""),
      before: h.effect?.before ?? null,
      after: h.effect ? h.effect.after : h.payload,
      reversible,
    };
  if (h.kind === "message")
    return {
      ...common,
      kind: h.kind,
      operation: h.operation,
      ref: h.ref,
      raises: h.raises,
      text: h.text,
      where: h.where,
      when: h.when,
    };
  return {
    ...common,
    kind: h.kind,
    drafts: h.drafts.map(([name, text]) => heldDraft(name, text, h.at)),
    attachments: h.attachments.map(([name, text]) => ({ name, text })),
  };
}
