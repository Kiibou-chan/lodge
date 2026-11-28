import { byCodePoint, parseWorkThreads, Raises, type ThreadState } from "#core";
import { Forbidden, LodgeError } from "./errors.ts";
import type { SessionRef } from "./ports.ts";
import type { Written } from "./results.ts";
import { readState, type Wiring } from "./state.ts";
import { writeMessage } from "./threads.ts";

const MAX_OPTIONS = 10;
const MAX_OPTION_LENGTH = 200;
const UNSHOWN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Variation_Selector}]/gu;

// Text without control, format, line and paragraph separator, and variation characters.
function shown(text: string): string {
  return text.replace(UNSHOWN, "");
}

// A question's options, each passed through shown and trimmed; refused when there are
// too many, when one is empty or too long, or when two are the same.
function questionOptions(options: readonly string[]): readonly string[] {
  if (options.length > MAX_OPTIONS)
    throw new LodgeError(`a question offers at most ${MAX_OPTIONS} options`);
  const cleaned = options.map((option) => shown(option).trim());
  const seen = new Set<string>();
  for (const option of cleaned) {
    if (!option) throw new LodgeError("an option must not be empty");
    if ([...option].length > MAX_OPTION_LENGTH)
      throw new LodgeError(`an option is at most ${MAX_OPTION_LENGTH} characters`);
    if (seen.has(option)) throw new LodgeError(`the options must differ: ${option} is given twice`);
    seen.add(option);
  }
  return cleaned;
}
function sessionOf(w: Wiring): SessionRef {
  const session = w.actor.kind === "agent" ? w.actor.session : null;
  if (session === null)
    throw new Forbidden("only a session's token asks and reads messages as the session");
  return session;
}
// Open a question on the session's task, as the session, in the role by.
export async function askAsSession(
  w: Wiring,
  by: string,
  text: string,
  options: readonly string[],
): Promise<Written> {
  const session = sessionOf(w),
    offered = questionOptions(options);
  if ((await readState(w.store)).snapshot.people.has(by))
    throw new LodgeError(`a session asks in its own role, not as ${by}`);
  return writeMessage(w, session.task, Raises.QUESTION, by, text, {
    options: offered.length ? offered : null,
  });
}
interface SessionMessage {
  readonly thread: string;
  readonly about: string;
  // The sequence number of the event that added the message: the cursor it is delivered after.
  readonly seq: number;
  readonly by: string;
  readonly when: string;
  readonly where: string | null;
  readonly text: string;
  readonly state: ThreadState;
}
export interface SessionMessages {
  readonly messages: readonly SessionMessage[];
  // The cursor to ask after next: the newest event of the session's questions read.
  readonly cursor: number;
}
// The messages added after the cursor to the threads the session opened, other than its own,
// oldest first; a held message is not in a thread until the person approves it.
export async function sessionMessages(w: Wiring, after: number): Promise<SessionMessages> {
  const session = sessionOf(w),
    rows = (await w.store.workThreads()).filter((row) => row.session === session.id),
    { threads } = parseWorkThreads(rows, (await readState(w.store)).snapshot.people);
  const messages: SessionMessage[] = [];
  let cursor = after;
  for (const row of rows) {
    const thread = threads.get(row.id);
    if (!thread) continue;
    thread.messages.forEach((message, i) => {
      const seq = row.cursors[i] ?? 0;
      cursor = Math.max(cursor, seq);
      if (seq <= after || row.writers[i] === session.id) return;
      const { by, when, where, text } = message;
      messages.push({
        thread: row.id,
        about: row.about,
        seq,
        by,
        when,
        where,
        text,
        state: thread.state,
      });
    });
  }
  messages.sort((a, b) => a.seq - b.seq || byCodePoint(a.thread, b.thread));
  return { messages, cursor };
}
