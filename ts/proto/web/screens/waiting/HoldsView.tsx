import { type Follower, type HeldUp, readHoldsUp } from "../../api/lanes.ts";
import type { WaitingItem } from "../../api/types.ts";
import { Tree, type TreeNode } from "../../parts/tree/Tree.tsx";
import { usePolled } from "../../parts/useLoad.ts";
import { itemKey } from "./kinds.ts";
import { WaitingRow } from "./WaitingRow.tsx";

const POLL_MS = 5000;
const KINDS = { part: "Part", subpart: "Subpart", step: "Step" } as const;
const WHY = {
  row: "in this plan",
  contract: "needs its contract",
  shape: "needs its shape of the code",
  built: "needs it built",
  "built-first": "needs it built before it is planned",
} as const;
const PLURAL = { part: "parts", subpart: "subparts", step: "steps" } as const;

const nodeOf = (follower: Follower): TreeNode => ({
  id: follower.id,
  label: follower.name,
  title: follower.name,
  meta: `${KINDS[follower.kind]}, ${WHY[follower.why]}`,
  children: follower.followers.map(nodeOf),
});
const everyOne = (followers: readonly Follower[]): Follower[] =>
  followers.flatMap((each) => [each, ...everyOne(each.followers)]);

// How many of each kind it holds up, such as "1 part and 2 steps".
function summary(followers: readonly Follower[]): string {
  const all = everyOne(followers);
  const said = (["part", "subpart", "step"] as const).flatMap((kind) => {
    const n = all.filter((each) => each.kind === kind).length;
    return n === 0 ? [] : [`${n} ${n === 1 ? kind : PLURAL[kind]}`];
  });
  if (said.length <= 1) return said.join("");
  return `${said.slice(0, -1).join(", ")}${said.length > 2 ? "," : ""} and ${said.at(-1)}`;
}

interface Props {
  readonly items: readonly WaitingItem[];
  readonly scope: string | null;
  readonly open: WaitingItem | null;
}

// Each thing that waits for the author with what is stuck behind it, the one that holds up most
// first, its followers hanging off it.
export function HoldsView({ items, scope, open }: Props) {
  const loaded = usePolled(() => readHoldsUp(scope), [scope], POLL_MS);
  const holds = new Map<string, HeldUp>(
    (loaded.data ?? []).map((held) => [`${held.project}~${held.proposal}`, held]),
  );
  const heldOf = (item: WaitingItem) =>
    item.kind === "proposal" ? holds.get(`${item.project}~${item.proposal}`) : undefined;
  const countOf = (item: WaitingItem) => heldOf(item)?.count ?? 0;
  const sorted = [...items].sort(
    (a, b) => countOf(b) - countOf(a) || Date.parse(a.at) - Date.parse(b.at),
  );
  const holding = sorted.filter((item) => countOf(item) > 0);
  const rest = sorted.filter((item) => countOf(item) === 0);
  return (
    <>
      <ol class="holds">
        {holding.map((item) => {
          const held = heldOf(item);
          return (
            <li key={itemKey(item)} class="holds-item">
              <ol class="rows">
                <WaitingRow item={item} active={item === open} />
              </ol>
              {held && (
                <div class="holds-tree">
                  <p class="holds-count">Holds up {summary(held.followers)}</p>
                  <Tree nodes={held.followers.map(nodeOf)} label="What waits on it" />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {rest.length > 0 && (
        <section class="holds-rest">
          <h2 class="holds-heading">Nothing on record waits on these</h2>
          <ol class="rows">
            {rest.map((item) => (
              <WaitingRow key={itemKey(item)} item={item} active={item === open} />
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
