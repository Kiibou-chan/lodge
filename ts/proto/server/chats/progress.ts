// One call of the session in the turn that runs: which tool, what it names, and when it started
// and was answered. A call still running has no end.
interface Step {
  readonly kind: string;
  readonly target?: string;
  readonly from: string;
  to?: string;
  // The call was answered with a refusal.
  refused?: true;
}
// The turn that runs in a chat, as the page shows it while it runs.
export interface Progress {
  readonly since: string;
  readonly steps: Step[];
}
// What a call names, for the line that says what the session is doing: a record's or a part's
// title, or the question of a point.
export function named(body: Readonly<Record<string, unknown>>): string {
  const key =
    body["tool"] === "open-point" ? "text" : body["title"] === undefined ? "name" : "title";
  const value = body[key];
  return typeof value === "string" ? value : "";
}
const refusal = (answer: unknown) =>
  typeof (answer as { error?: unknown } | null)?.error === "string";

// What the running turn of each chat has done so far. It is kept while the turn runs only: once
// the turn has ended the chat itself shows what it made.
export function turnProgress(now: () => string = () => new Date().toISOString()) {
  const running = new Map<string, Progress>();
  const open = new Map<string, Step>();
  return {
    begin: (project: string) => void running.set(project, { since: now(), steps: [] }),
    end: (project: string) => void running.delete(project),
    of: (project: string): Progress | undefined => running.get(project),
    // A step that starts and ends apart, such as a tool of the session's own that the server
    // only hears of; `key` names it for its end.
    opens(project: string, key: string, kind: string, target: string) {
      const step: Step = { kind, ...(target === "" ? {} : { target }), from: now() };
      running.get(project)?.steps.push(step);
      open.set(key, step);
    },
    closes(key: string, refused: boolean) {
      const step = open.get(key);
      open.delete(key);
      if (!step) return;
      step.to = now();
      if (refused) step.refused = true;
    },
    // Runs one call of the session as a step of the turn that runs; outside a turn it only runs.
    async step<T>(project: string, kind: string, target: string, run: () => Promise<T>) {
      const turn = running.get(project);
      if (!turn) return run();
      const step: Step = { kind, ...(target === "" ? {} : { target }), from: now() };
      turn.steps.push(step);
      try {
        const answer = await run();
        if (refusal(answer)) step.refused = true;
        return answer;
      } catch (error) {
        step.refused = true;
        throw error;
      } finally {
        step.to = now();
      }
    },
  };
}
