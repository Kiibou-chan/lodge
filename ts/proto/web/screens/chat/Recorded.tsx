import { Zap } from "lucide-preact";
import type { Shown } from "../../api/records.ts";
import { count } from "../../parts/count.ts";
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
  const inPart = (row: Held, part: string) => row.part === part || row.also.includes(part);
  const parts = chat.roadmap.parts.filter((part) => held.some((row) => inPart(row, part.id)));
  const names = new Map(chat.roadmap.parts.map((part) => [part.id, part.name]));
  const [by, setBy] = useRemembered<"part" | "area">("recorded/by", "part");
  // By part once the project has parts; what belongs to no part comes last.
  const groups: readonly { title: string; rows: readonly Held[] }[] =
    by === "part" && parts.length > 0
      ? [
          ...parts.map((part) => ({
            title: part.name,
            rows: held.filter((row) => inPart(row, part.id)),
          })),
          { title: "No part", rows: held.filter((row) => row.part === null) },
        ].filter((group) => group.rows.length > 0)
      : [...new Set(cards.map((card) => card.area))].map((area) => ({
          title: area,
          rows: held.filter((row) => row.card.area === area),
        }));
  // A record that is open shows once, under the first of its rows.
  const first = new Map<string, Held>();
  for (const each of groups.flatMap((group) => group.rows))
    if (!first.has(each.card.id)) first.set(each.card.id, each);
  const open = cards.filter((card) => {
    const shown = records.get(card.record);
    return shown?.confirmable === true;
  }).length;
  const unseen = cards.filter((card) => !card.seen).length;
  const row = (group: string, held: Held) => {
    const { card } = held;
    const shown = records.get(card.record);
    const standing = standingOf(card, shown);
    const lead =
      first.get(card.id) === held && groups.find((g) => g.rows.includes(held))?.title === group;
    return (
      <li
        key={held.key}
        id={lead ? `beside-${card.id}` : undefined}
        data-open={picked === card.id || undefined}
      >
        <button
          type="button"
          class="recorded-row"
          data-tone={standing.tone}
          aria-expanded={picked === card.id}
          onClick={() => onPick(picked === card.id ? null : card.id)}
        >
          <standing.icon size={14} aria-label={standing.title} />
          <span>
            {held.of === null ? (shown?.level1.title ?? "") : held.title}
            {held.of !== null && <span class="meta"> · {held.of}</span>}
          </span>
          {!card.seen && <span class="fresh">New</span>}
        </button>
        {picked === card.id && lead && shown && (
          <RecordDetail
            project={chat.project}
            item={card}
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
          ? "No records yet. The session lists them here as it writes them down."
          : [
              count(cards.length, "record"),
              open > 0 && `${open} not confirmed`,
              unseen > 0 && `${unseen} not yet seen`,
            ]
              .filter(Boolean)
              .join(" · ")}
      </p>
      {parts.length > 0 && (
        <fieldset class="segments recorded-by">
          <legend class="label">Group</legend>
          {(["part", "area"] as const).map((each) => (
            <button
              key={each}
              type="button"
              class={by === each ? "on" : undefined}
              aria-pressed={by === each}
              onClick={() => setBy(each)}
            >
              {each === "part" ? "By part" : "By area"}
            </button>
          ))}
        </fieldset>
      )}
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
                    <span class="meta"> · {PROPOSAL[proposal.state]}</span>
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
