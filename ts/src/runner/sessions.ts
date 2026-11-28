import type { AgentSession } from "./local-agent.ts";

// A local session the runner started; it holds no session token.
export interface LiveSession {
  readonly session: string;
  readonly task: string;
  readonly folder: string;
  readonly agent: AgentSession;
}
// The says a session may have waiting for their turn, by count and by UTF-8 bytes.
const WAITING_SAYS = 8;
const WAITING_BYTES = 4 * 1024 * 1024;
interface Said {
  // The position of the last `say` delivered.
  upTo: number;
  // The sizes of the says not yet answered, oldest first.
  readonly waiting: number[];
  // The position of the first say over the bound, until it is delivered.
  missed: number | null;
  replies: number;
  ending: boolean;
}
type Take = "deliver" | "again" | "over" | "gone";

// The live local sessions of this machine and the held slots, at most `limit`; one per folder.
export class Sessions {
  private readonly live = new Map<string, LiveSession>();
  private readonly said = new Map<string, Said>();
  private held = 0;
  constructor(private readonly limit: number) {}
  get full(): boolean {
    return this.live.size + this.held >= this.limit;
  }
  // A slot with no folder and no session here, as a cloud start takes; the answer releases it once.
  hold(): () => void {
    this.held++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.held--;
    };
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
    this.said.set(entry.session, {
      upTo: -1,
      waiting: [],
      missed: null,
      replies: 0,
      ending: false,
    });
  }
  get(session: string): LiveSession | undefined {
    return this.live.get(session);
  }
  remove(session: string): void {
    this.live.delete(session);
    this.said.delete(session);
  }
  ids(): readonly string[] {
    return [...this.live.keys()];
  }
  all(): readonly LiveSession[] {
    return [...this.live.values()];
  }
  // The session's process exited or is being stopped: no later say reaches it.
  ending(session: string): void {
    const said = this.said.get(session);
    if (said) said.ending = true;
  }
  // A reply: the first answers the brief, each later one the oldest waiting say.
  replied(session: string): void {
    const said = this.said.get(session);
    if (!said) return;
    if (said.replies > 0) said.waiting.shift();
    said.replies++;
  }
  // Whether a say of `bytes` at `upTo` is delivered, was delivered before, or is over the bound.
  take(session: string, upTo: number, bytes: number): Take {
    const said = this.said.get(session);
    if (!said || said.ending) return "gone";
    if (upTo <= said.upTo) return "again";
    const waiting = said.waiting.reduce((sum, size) => sum + size, 0);
    // Nothing past a say not delivered is, so a relayed position never passes an undelivered say.
    const past = said.missed !== null && upTo > said.missed;
    if (past || said.waiting.length >= WAITING_SAYS || waiting + bytes > WAITING_BYTES) {
      said.missed = Math.min(said.missed ?? upTo, upTo);
      return "over";
    }
    if (said.missed === upTo) said.missed = null;
    said.upTo = upTo;
    said.waiting.push(bytes);
    return "deliver";
  }
}
