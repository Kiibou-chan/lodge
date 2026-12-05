import type { Chat, ChatEvent } from "../../api/chat.ts";
import { stamp } from "../../parts/stamp.ts";

type Tool = Extract<ChatEvent, { kind: "call" }>["tool"];
// Whether lodge's server has the operation behind a call today.
const IN_LODGE: Readonly<Record<Tool, "yes" | "partly" | "no">> = {
  add: "yes",
  confirm: "yes",
  ask: "yes",
  reply: "yes",
  close: "yes",
  propose: "partly",
  answer: "partly",
  heading: "no",
  "to-ask": "no",
  "look-up": "no",
  "open-point": "no",
  "settle-point": "no",
  discuss: "no",
  "ask-instead": "no",
  "name-suggest": "no",
  "name-dismiss": "no",
  "preference-suggest": "no",
  "preference-answer": "no",
  retract: "no",
  respond: "no",
  stop: "no",
  "point-now": "no",
  rename: "no",
  part: "no",
  "parts-withdraw": "no",
  "part-edit": "no",
  place: "no",
  share: "no",
  "part-move": "no",
  "part-set": "no",
  "part-plan": "partly",
  todo: "no",
  "todo-done": "no",
  reopen: "no",
  undo: "no",
  check: "no",
  step: "no",
  "step-edit": "no",
  "step-drop": "no",
  build: "no",
  built: "no",
  "build-back": "no",
  "build-stop": "no",
  "step-ok": "no",
  contract: "no",
  shape: "no",
  decide: "no",
  "plan-read": "no",
  overturn: "no",
  waits: "no",
  "run-pause": "no",
  "run-resume": "no",
  "part-again": "no",
  "roadmap-new": "no",
  question: "no",
  "questions-ready": "no",
  "question-sort": "no",
  "questions-confirm": "no",
  "questions-drop": "no",
  "talk-areas": "no",
  "talk-settle": "no",
  "talk-ask": "no",
  "talk-later": "no",
  "talk-withdraw": "no",
  "talk-say": "no",
  "talk-answer": "no",
  "talk-check": "no",
  "talk-missed": "no",
  "talk-done": "no",
  "talk-seat": "no",
  "pass-on": "no",
  term: "no",
  "term-confirm": "no",
  "term-remove": "no",
  "passed-on": "no",
  "pass-back": "no",
  "passed-back": "no",
  ran: "no",
  merge: "no",
  "take-back": "no",
  "bring-back": "no",
  discard: "no",
  "merge-agent": "no",
};
const GAP = { yes: null, partly: "Partly in lodge", no: "Not in lodge yet" } as const;
const WHO = { person: "You", session: "Session" } as const;

// The arguments of a call, without what every event carries.
function argsOf({ id, at, by, kind, ...rest }: ChatEvent): readonly [string, string][] {
  return Object.entries(rest)
    .filter(([name]) => name !== "tool")
    .map(([name, value]) => [name, typeof value === "string" ? value : JSON.stringify(value)]);
}

// The chat as a session reads it back: every message, and every call to lodge by the person or
// the session, in order. The page draws the chat from this list alone.
export function ChatCalls({ chat }: { readonly chat: Chat }) {
  return (
    <div class="chat-flow chat-calls">
      <p class="meta">
        What a session reads when it takes up this chat: each message, and each call to lodge made
        by you or by the session.
      </p>
      <ol>
        {chat.events.map((event) => (
          <li key={event.id} class="call-row" data-by={event.by}>
            <span class="meta">{stamp(event.at)}</span>
            <span class="meta">{WHO[event.by]}</span>
            {event.kind === "message" ? (
              <p class="call-text">{event.text}</p>
            ) : (
              <p class="call-made">
                <code>{event.tool}</code>
                {GAP[IN_LODGE[event.tool]] && (
                  <span class="kind" data-tone="held">
                    {GAP[IN_LODGE[event.tool]]}
                  </span>
                )}
                {argsOf(event).map(([name, value]) => (
                  <span key={name} class="call-arg">
                    <span class="meta">{name}</span> {value}
                  </span>
                ))}
              </p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
