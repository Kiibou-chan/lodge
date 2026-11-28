import { type EndReason, type Parsed, REASON_LIMIT, type Refusal, type ToRunner } from "#core";

const REPLY_LIMIT = 256 * 1024;
export type Refused = Extract<Parsed<ToRunner>, { kind: "refused" }>;
export const utf8 = (text: string): number => new TextEncoder().encode(text).length;
// A reply over the bound is replaced by a line saying so.
export function bounded(text: string): string {
  const size = utf8(text);
  return size <= REPLY_LIMIT
    ? text
    : `lodge: the session's reply of ${size} bytes is over the ${REPLY_LIMIT} a reply may carry, so it was not sent.`;
}
// The refusal of a start frame the parser refused.
export function malformedReason(parsed: Refused): Refusal {
  if (parsed.field === "depth") return "depth";
  if (parsed.field === "brief" && parsed.problem === "too-long") return "brief-too-long";
  return "malformed";
}
// A reason as an `exited` frame carries it: an agent's text cut to the protocol's bound.
export function boundReason(reason: EndReason | null): EndReason | null {
  return reason?.by === "agent"
    ? { by: "agent", text: reason.text.slice(0, REASON_LIMIT) }
    : reason;
}
