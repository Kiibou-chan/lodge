import type { AgentSession } from "./local-agent.ts";

// A local session the runner started; it holds no session token.
export interface LiveSession {
  readonly session: string;
  readonly task: string;
  readonly folder: string;
  readonly agent: AgentSession;
}

// The live local sessions of this machine, at most `limit`, one per folder.
export class Sessions {
  private readonly live = new Map<string, LiveSession>();
  // The position of the last `say` delivered to each session.
  private readonly delivered = new Map<string, number>();
  constructor(private readonly limit: number) {}
  get full(): boolean {
    return this.live.size >= this.limit;
  }
  busy(folder: string): boolean {
    for (const entry of this.live.values()) if (entry.folder === folder) return true;
    return false;
  }
  add(entry: LiveSession): void {
    if (this.full) throw new Error("the session limit is reached");
    if (this.live.has(entry.session)) throw new Error("the session is already live");
    if (this.busy(entry.folder)) throw new Error("the folder is busy");
    this.live.set(entry.session, entry);
  }
  get(session: string): LiveSession | undefined {
    return this.live.get(session);
  }
  remove(session: string): void {
    this.live.delete(session);
    this.delivered.delete(session);
  }
  ids(): readonly string[] {
    return [...this.live.keys()];
  }
  all(): readonly LiveSession[] {
    return [...this.live.values()];
  }
  // True, and recorded, when `upTo` is above the last position delivered to a live session.
  deliver(session: string, upTo: number): boolean {
    if (!this.live.has(session)) return false;
    if (upTo <= (this.delivered.get(session) ?? -1)) return false;
    this.delivered.set(session, upTo);
    return true;
  }
}
