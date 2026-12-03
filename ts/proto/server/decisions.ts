import { person, type Store } from "#app";
import { confirmableIds, derive, level3, load } from "#core";

type Ask = (operation: string, body: Record<string, unknown>) => Promise<unknown>;
interface Listed {
  readonly items: readonly { readonly id: string }[];
}
const MANY = 100_000;

// A project's decisions with what the server tells only on a decision's own page: the entries it
// made or changed, the task it belongs to, and how it stands to other decisions. The server has no
// read for this yet, so the project's records are loaded here, once for all of them.
export function decisionDesk(
  ask: Ask,
  who: string,
  storeFor: (project: string, actor: ReturnType<typeof person>) => Store,
) {
  async function placed(project: string) {
    const { items } = (await ask("timeline", { project, limit: MANY })) as Listed;
    const [current] = await storeFor(project, person(who)).trees();
    const snapshot = load(current);
    const derived = derive(snapshot);
    const confirmable = confirmableIds(snapshot, derived, who);
    const about = new Map(items.map(({ id }) => [id, level3(snapshot, derived, id)]));
    const linked = (id: string, label: string) =>
      (about.get(id)?.links ?? []).filter(([each]) => each === label).map(([, to]) => to);
    // How many earlier decisions one stands in place of, through every rewrite.
    const earlier = (id: string): number =>
      linked(id, "replaces").reduce((sum, each) => sum + 1 + earlier(each), 0);
    return items.map((item) => ({
      ...item,
      entries: [
        ...new Set(
          (about.get(item.id)?.links ?? [])
            .filter(([label, to]) => label.startsWith("changes") && to.startsWith("s-"))
            .map(([, to]) => to),
        ),
      ],
      task: about.get(item.id)?.workItem ?? null,
      confirmable: confirmable.has(item.id),
      rewrites: earlier(item.id),
      // The decision this one only confirms, and the decision that confirms this one.
      confirms: linked(item.id, "confirms")[0] ?? null,
      confirmedBy: linked(item.id, "confirmed by")[0] ?? null,
    }));
  }
  return {
    // The desk's answer to its operation, or undefined for any other.
    async answer(operation: string, body: Record<string, unknown>): Promise<unknown> {
      if (operation !== "decisions-placed") return undefined;
      return { items: await placed(body["project"] as string) };
    },
  };
}
