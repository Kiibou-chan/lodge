// asks: waits for the person's answer; working: a turn runs; idle: waits for her next message.
export type SessionState = "asks" | "working" | "idle" | "ended";

const WORDS: Readonly<Record<SessionState, string>> = {
  asks: "Waiting for your answer",
  working: "Working…",
  idle: "Ready",
  ended: "Ended",
};

// A session's state as a dot with its words beside it; the dot pulses while a turn runs.
export function SessionDot({ state }: { readonly state: SessionState }) {
  return (
    <span class="session-state" role="status">
      <span class="session-dot" data-state={state} aria-hidden="true" />
      <span class="session-line">{WORDS[state]}</span>
    </span>
  );
}
