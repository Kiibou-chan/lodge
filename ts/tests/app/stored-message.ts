import type { Store } from "#app";

// A message held before Q1, injected below the relay that now flags messages.
export async function storedMessage(
  store: Pick<Store, "hold">,
  ref: string,
  text: string,
  {
    person = "ada",
    by = "agent coordinator",
    operation = "reply",
    where = "chat",
    when = "2026-10-29 09:00",
  }: {
    person?: string;
    by?: string;
    operation?: "ask" | "reply";
    where?: string;
    when?: string;
  } = {},
) {
  return {
    held: await store.hold({
      kind: "message",
      person,
      by,
      operation,
      ref,
      raises: operation === "ask" ? "question" : null,
      text,
      where,
      when,
    }),
  };
}
