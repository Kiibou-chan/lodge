import type { Ask } from "../chats/asking.ts";
import { checkPreference } from "./check.ts";
import type { Followed, Preference } from "./types.ts";

type Body = Readonly<Record<string, unknown>>;
interface Deps {
  readonly kept: readonly Preference[];
  readonly save: (preferences: readonly Preference[]) => Promise<void>;
  // Checks a sentence once it is saved; without it nothing is checked.
  readonly ask?: Ask | undefined;
  // Whether a real session answers in the chats, and so reads the preferences.
  readonly live: boolean;
}
const sentenceOf = (body: Body) => {
  const text = body["text"];
  if (typeof text !== "string" || text.trim() === "")
    throw new Error("Write the preference and try again.");
  return text.trim();
};
const scopeOf = (body: Body) => (typeof body["project"] === "string" ? body["project"] : "all");

// The person's working preferences: sentences on how sessions work with her, for all projects
// or for one. The server has no such setting yet.
export function preferenceDesk(deps: Deps) {
  let all = [...deps.kept];
  let last = Math.max(0, ...all.map((each) => Number(each.id.slice(2))));
  const put = (next: Preference[]) => {
    all = next;
    return deps.save(all);
  };
  const change = (id: string, how: (each: Preference) => Preference) =>
    put(all.map((each) => (each.id === id ? how(each) : each)));
  const one = (id: unknown) => {
    const found = all.find((each) => each.id === id);
    if (!found) throw new Error("This preference is gone. Reload the page.");
    return found;
  };
  // Checks a sentence after it was saved, and notes what the check found beside it.
  const check = (id: string) => {
    const { ask } = deps;
    if (!ask) return;
    const fresh = one(id);
    const { finding: _, ...plain } = fresh;
    void change(id, () => ({ ...plain, checking: true }));
    const others = all.filter(
      (each) => each.id !== id && (each.scope === "all" || each.scope === fresh.scope),
    );
    void checkPreference(ask, fresh, others).then((finding) =>
      // A sentence changed while its check ran is checked for its new text.
      change(id, (now) =>
        now.text !== fresh.text || now.scope !== fresh.scope
          ? now
          : { ...plain, ...(finding ? { finding } : {}) },
      ),
    );
  };
  const add = async (text: string, scope: string) => {
    last += 1;
    const made = { id: `p-${last}`, text, scope, at: new Date().toISOString() };
    await put([...all, made]);
    check(made.id);
    return made;
  };
  // The preferences a session of a project works under: its own, then those for all projects.
  const inForce = (project: string): readonly Followed[] =>
    all
      .filter((each) => each.finding?.kind !== "fixed")
      .filter((each) => each.scope === project || each.scope === "all")
      .sort((a, b) => Number(a.scope === "all") - Number(b.scope === "all"))
      .map(({ id, text, scope }) => ({ id, text, scope: scope === "all" ? "all" : "project" }));
  return {
    add,
    inForce,
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      switch (operation) {
        case "preferences-read": {
          const project = body["project"];
          return Promise.resolve({
            live: deps.live,
            all: all.filter((each) => each.scope === "all"),
            project: all.filter((each) => each.scope === project),
          });
        }
        case "preference-add":
          return add(sentenceOf(body), scopeOf(body)).then(() => ({}));
        case "preference-edit": {
          const { id } = one(body["id"]);
          const text = sentenceOf(body);
          return change(id, (each) => ({ ...each, text })).then(() => {
            check(id);
            return {};
          });
        }
        case "preference-move": {
          const { id } = one(body["id"]);
          const scope = scopeOf(body);
          return change(id, (each) => ({ ...each, scope })).then(() => {
            check(id);
            return {};
          });
        }
        case "preference-remove": {
          const { id } = one(body["id"]);
          return put(all.filter((each) => each.id !== id)).then(() => ({}));
        }
        default:
          return undefined;
      }
    },
  };
}
