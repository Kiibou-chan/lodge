import type { ActStamp } from "./act-model.ts";
import { LodgeError } from "./errors.ts";
import type { Held } from "./ports.ts";
import type { Wiring } from "./state.ts";
import type { ActHandlers } from "./workflow-ports.ts";

export type HeldActRow = Extract<Held, { readonly kind: "act" }>;
const NO_HANDLER = "nothing handles this act yet; nothing was written";

// Why a flagged act can no longer be reversed; null when it can, and for any row not flagged.
export async function reversibility(handlers: ActHandlers, h: Held): Promise<string | null> {
  if (h.kind !== "act" || h.state !== "flagged") return null;
  const handler = handlers[h.act];
  if (handler === undefined) return "nothing handles this act yet";
  if (h.effect === undefined) return "its effect was not recorded";
  return handler.reversible(h.project, h.effect);
}
// Her approval: an open act applied as her, a flagged act confirmed as it stands.
export async function approveAct(
  w: Wiring,
  handlers: ActHandlers,
  h: HeldActRow,
): Promise<"done" | "already"> {
  const by = w.actor.kind;
  if (h.state === "flagged") {
    const handler = handlers[h.act];
    if (handler?.confirm && h.effect !== undefined)
      return handler.confirm(h.project, w.actor, h.effect, {
        seq: h.seq,
        event: "act-approved",
        from: "flagged",
        by,
      });
    const result = await w.store.mark(
      { seq: h.seq, event: "act-approved", from: "flagged", by },
      null,
    );
    if (result !== "already" && h.effect !== undefined)
      await handlers[h.act]?.confirmed?.(h.project, h.effect);
    return result;
  }
  const handler = handlers[h.act];
  if (handler === undefined) throw new LodgeError(NO_HANDLER);
  const problems = await handler.check(h.project, w.actor, h.payload, h);
  if (problems.length) throw new LodgeError(`${problems.join("; ")}; nothing was written`);
  const stamp: ActStamp = { seq: h.seq, event: "act-approved", from: "open", by };
  return (await handler.apply(h.project, w.actor, h.payload, stamp, h)) === "already"
    ? "already"
    : "done";
}
// Her decline: an open act is closed unapplied, a flagged act is reversed as her.
export async function declineAct(
  w: Wiring,
  handlers: ActHandlers,
  h: HeldActRow,
  reason: string,
): Promise<"done" | "already"> {
  const by = w.actor.kind;
  if (h.state === "open")
    return w.store.mark({ seq: h.seq, event: "act-declined", from: "open", by }, reason);
  const locked = await reversibility(handlers, h);
  if (locked !== null) throw new LodgeError(`no longer reversible: ${locked}`);
  const handler = handlers[h.act];
  if (handler === undefined || h.effect === undefined) throw new LodgeError(NO_HANDLER);
  const stamp: ActStamp = { seq: h.seq, event: "act-reversed", from: "flagged", by };
  return handler.reverse(h.project, w.actor, h.effect, reason, stamp);
}
