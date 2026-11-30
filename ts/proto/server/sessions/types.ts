// A session as the Sessions place shows it. The server launches none without a runner, so the
// prototype keeps made-up ones in memory.
export interface Message {
  readonly by: "session" | "person";
  readonly text: string;
  readonly at: string;
  // The answers a question offers; the person may also write her own.
  readonly options?: readonly string[];
}
// asks: waits for the person's answer; working: a turn runs; idle: waits for her next message.
type SessionState = "asks" | "working" | "idle";
export interface DeskSession {
  readonly id: string;
  readonly project: string;
  // Null for a project chat, which belongs to the project and no task.
  readonly task: { readonly id: string; readonly title: string; readonly step: string } | null;
  readonly agent: string;
  readonly machine: string;
  readonly started: string;
  readonly ended: { readonly at: string; readonly why: string } | null;
  readonly state: SessionState;
  // What the session last said it is doing.
  readonly status: string;
  readonly steps: readonly { readonly text: string; readonly state: string }[];
  readonly messages: readonly Message[];
}
