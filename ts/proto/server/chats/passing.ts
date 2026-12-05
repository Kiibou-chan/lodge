// A matter that is the project's, passed from a plan's chat to the project's chat and its answer
// back, without the author carrying it: each call stands in the chat it was made in and arrives
// in the other, where it starts a turn.
import { passedOn } from "../../shared/passedOn.ts";
import { type ChatLog, threadOf } from "./log.ts";

type Body = Readonly<Record<string, unknown>>;
const session = { kind: "call", by: "session" } as const;
const textIn = (body: Body, name: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`${String(body["tool"])} needs "${name}" as text`);
  return value.trim();
};

// One such call of a session in the chat `at` of the project's chat `base`: what it answers, and
// the chat it arrives in. Undefined for any other tool.
export function passCall(
  base: ChatLog,
  at: ChatLog,
  body: Body,
): { readonly result: unknown; readonly arrives: ChatLog } | undefined {
  switch (body["tool"]) {
    case "pass-on": {
      if (at.thread === null)
        throw new Error("pass-on is for a plan's chat: this is the project's chat already");
      const [text, needs] = [textIn(body, "text"), textIn(body, "needs")];
      const made = at.put({ ...session, tool: "pass-on", of: at.thread, text, needs });
      base.put({ ...session, tool: "passed-on", of: at.thread, matter: made.id, text, needs });
      return { result: { matter: made.id }, arrives: base };
    }
    case "pass-back": {
      if (at.thread !== null)
        throw new Error("pass-back answers a matter in the project's chat, not in a plan's");
      const waiting = passedOn(base.events).filter((each) => each.answer === null);
      const matter = waiting.find((each) => each.id === body["matter"]);
      if (!matter)
        throw new Error(
          `no matter ${String(body["matter"])} waits for an answer: ${waiting.map((each) => each.id).join(", ") || "none does"}`,
        );
      const text = textIn(body, "text");
      const made = base.put({ ...session, tool: "pass-back", matter: matter.id, text });
      const plan = threadOf(base, matter.of);
      plan.put({ ...session, tool: "passed-back", of: matter.of, matter: matter.id, text });
      return { result: { id: made.id }, arrives: plan };
    }
    default:
      return undefined;
  }
}
