// The matters the plans of a project passed on to the project's chat, as the chat's list gives
// them, each with its answer once it has one. The server and the page both read it from here.
import { isCall, type Listed } from "./planCalls.ts";
import { visible } from "./takeback.ts";

export interface Passed {
  // The call that passed it on, in the plan's chat.
  readonly id: string;
  readonly at: string;
  // The part or subpart whose plan passed it on.
  readonly of: string;
  readonly text: string;
  readonly needs: string;
  // Where it stands in the project's chat.
  readonly arrived: string | null;
  readonly answer: { readonly id: string; readonly at: string; readonly text: string } | null;
}

export function passedOn(events: readonly Listed[]): readonly Passed[] {
  const passed = new Map<string, Passed>();
  for (const event of visible(events)) {
    if (isCall(event, "pass-on")) {
      const { id, at, of, text, needs } = event;
      passed.set(id, { id, at, of, text, needs, arrived: null, answer: null });
      continue;
    }
    const matter = isCall(event, "passed-on") || isCall(event, "pass-back") ? event.matter : null;
    const before = matter === null ? undefined : passed.get(matter);
    if (!before) continue;
    if (isCall(event, "passed-on")) passed.set(before.id, { ...before, arrived: event.id });
    else if (isCall(event, "pass-back"))
      passed.set(before.id, {
        ...before,
        answer: { id: event.id, at: event.at, text: event.text },
      });
  }
  return [...passed.values()];
}
