import { Zap } from "lucide-preact";
import { useState } from "preact/hooks";
import type { Shown } from "../../api/records.ts";
import { byPart, NO_PART } from "../../parts/byPart.ts";
import { count } from "../../parts/count.ts";
import { type GroupBy, GroupSwitch } from "../../parts/GroupSwitch.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { RecordDetail } from "./RecordDetail.tsx";
import { standingOf } from "./standing.ts";
import { type ChatView, type Held, heldRows, type Proposed } from "./view.ts";

const PROPOSAL: Readonly<Record<Proposed["state"], string>> = {
  asks: "Waiting for your answer",
  done: "Done",
  declined: "Not done",
  withdrawn: "Withdrawn by the session",
};

// How a proposal ended: a contract, a plan, or a shape of the code says whose go it got.
const GATE = { declined: "Not accepted", withdrawn: "Replaced by a newer proposal" } as const;
const outcomeOf = (proposal: Proposed) => {
  if (!["contract", "plan", "shape"].includes(proposal.operation) || proposal.state === "asks")
    return PROPOSAL[proposal.state];
  if (proposal.state !== "done") return GATE[proposal.state];
  return proposal.by === "session" ? "Decided by the session" : "Accepted by you";
};

interface Props {
  readonly chat: ChatView;
  readonly records: ReadonlyMap<string, Shown>;
  // The chat item of the record that is open here.
  readonly picked: string | null;
  readonly onPick: (item: string | null) => void;
  readonly onGo: (item: string) => void;
  readonly onChanged: () => void;
}
// Everything the chat produced: its records by part or by area, each with how far it stands,
// and the work it proposed. A record's row opens the record in place, with its threads.
export function Recorded({ chat, records, picked, onPick, onGo, onChanged }: Props) {
  const cards = chat.items
    .filter((item) => item.kind === "record")
    .filter((card) => !card.replaced);
  // A roadmap that waits stands above, as it is now.
  const proposals = chat.items
    .filter((item) => item.kind === "action")
    .filter((item) => item.operation !== "roadmap" || item.state !== "asks");
  const held = heldRows(cards);
  const inParts = byPart(chat.roadmap.parts, held, (row) => [
    ...(row.part === null ? [] : [row.part]),
    ...row.also,
  ]);
  const grouped = inParts.some((group) => group.part !== null);
  const names = new Map(chat.roadmap.parts.map((part) => [part.id, part.name]));
  const [by, setBy] = useRemembered<GroupBy>("recorded/by", "part");
  // By part once the project has parts; what belongs to no part comes last.
  const groups: readonly { title: string; rows: readonly Held[] }[] =
    by === "part" && grouped
      ? inParts.map(({ part, rows }) => ({ title: part?.name ?? NO_PART, rows }))
      : [...new Set(cards.map((card) => card.area))].map((area) => ({
          title: area,
          rows: held.filter((row) => row.card.area === area),
        }));
  // The row she opened a record from. A record that was opened from the chat shows under the
  // first of its rows.
  const [from, setFrom] = useState<{ card: string; row: string } | null>(null);
  const first = new Map<string, Held>();
  for (const each of groups.flatMap((group) => group.rows))
    if (!first.has(each.card.id)) first.set(each.card.id, each);
  const open = held.filter((row) => records.get(row.card.record)?.confirmable === true).length;
  const unseen = cards.filter((card) => !card.seen).length;
  const row = (group: string, held: Held) => {
    const { card } = held;
    const shown = records.get(card.record);
    const standing = standingOf(card, shown);
    const lead =
      first.get(card.id) === held && groups.find((g) => g.rows.includes(held))?.title === group;
    const here = `${group}/${held.key}`;
    const opened =
      picked === card.id && (from?.card === card.id ? from.row === here : lead === true);
    return (
      <li
        key={held.key}
        id={lead ? `beside-${card.id}` : undefined}
        data-open={opened || undefined}
      >
        <button
          type="button"
          class="recorded-row"
          data-tone={standing.tone}
          aria-expanded={opened}
          onClick={() => {
            setFrom(opened ? null : { card: card.id, row: here });
            onPick(opened ? null : card.id);
          }}
        >
          <standing.icon size={14} aria-label={standing.title} />
          <span>
            {held.of === null ? (shown?.level1.title ?? "") : held.title}
            {held.of !== null && <span class="meta"> · {held.of}</span>}
          </span>
          {!card.seen && <span class="fresh">New</span>}
        </button>
        {opened && shown && (
          <RecordDetail
            project={chat.project}
            item={card}
            {...(from?.card === card.id ? { entry: held.key } : {})}
            shown={shown}
            parts={names}
            onChanged={onChanged}
          />
        )}
      </li>
    );
  };
  return (
    <>
      <h2 class="label">Recorded</h2>
      <p class="meta">
        {cards.length === 0
          ? "No entries yet. The session lists them here as it writes them down."
          : [
              count(held.length, "entry", "entries"),
              open > 0 && `${open} not confirmed`,
              unseen > 0 && `${unseen} not yet seen`,
            ]
              .filter(Boolean)
              .join(" · ")}
      </p>
      {grouped && <GroupSwitch by={by} onBy={setBy} class="recorded-by" />}
      {groups.map((group) => (
        <section key={group.title}>
          <h3>
            {group.title} <span class="meta">{group.rows.length}</span>
          </h3>
          <ul class="recorded-rows">{group.rows.map((each) => row(group.title, each))}</ul>
        </section>
      ))}
      {proposals.length > 0 && (
        <section>
          <h2 class="label">Proposals</h2>
          <ul class="recorded-rows">
            {proposals.map((proposal) => (
              <li key={proposal.id}>
                <button
                  type="button"
                  class="recorded-row"
                  data-tone={proposal.state === "asks" ? "start" : undefined}
                  onClick={() => onGo(proposal.id)}
                >
                  <Zap size={14} aria-hidden="true" />
                  <span>
                    {proposal.title}
                    <span class="meta"> · {outcomeOf(proposal)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
