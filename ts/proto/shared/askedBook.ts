// The questions a talk asks the author and where each stands: open, answered by her, settled by
// an answer of hers, taken back, or asked afresh. The server, the cards, and the chat lines
// all read a talk's questions through this.

// What she answered, with the index of the way where she chose one.
export interface Reply {
  readonly text: string;
  readonly way?: number;
}
export interface Standing {
  readonly key: string;
  reply: Reply | null;
  // Whether a settled thing says her answer settled it.
  answered: boolean;
  // Whether the session took the question back or asked it afresh under the same key.
  withdrawn: boolean;
}

export const isOpen = (question: Pick<Standing, "reply" | "answered" | "withdrawn">) =>
  question.reply === null && !question.answered && !question.withdrawn;

export function askedBook<T extends Standing>() {
  const entries = new Map<string, T>();
  return {
    // A key asked again starts the question afresh, at the end.
    ask(entry: T) {
      const old = entries.get(entry.key);
      if (old) old.withdrawn = true;
      entries.delete(entry.key);
      entries.set(entry.key, entry);
    },
    reply(key: string, reply: Reply) {
      const entry = entries.get(key);
      if (entry) entry.reply = reply;
    },
    settle(key: string) {
      const entry = entries.get(key);
      if (entry) entry.answered = true;
    },
    withdraw(key: string) {
      const entry = entries.get(key);
      if (entry) entry.withdrawn = true;
      entries.delete(key);
    },
    get: (key: string): T | undefined => entries.get(key),
    list: (): T[] => [...entries.values()],
    clear() {
      for (const entry of entries.values()) entry.withdrawn = true;
      entries.clear();
    },
  };
}
