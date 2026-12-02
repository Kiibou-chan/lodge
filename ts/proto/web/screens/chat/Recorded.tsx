import { Zap } from "lucide-preact";
import type { Shown } from "../../api/records.ts";
import { count } from "../../parts/count.ts";
import { useRemembered } from "../../parts/Memory.tsx";
import { RecordDetail } from "./RecordDetail.tsx";
import { standingOf } from "./standing.ts";
import type { Recorded as Card, ChatView, Proposed } from "./view.ts";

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
  const inPart = (card: Card, part: string) => card.part === part || card.also.includes(part);
  const parts = chat.roadmap.parts.filter((part) => cards.some((card) => inPart(card, part.id)));
  const [by, setBy] = useRemembered<"part" | "area">("recorded/by", "part");
  // By part once the project has parts; the records of no part come last.
  const groups: readonly { title: string; cards: readonly Card[] }[] =
    by === "part" && parts.length > 0
      ? [
          ...parts.map((part) => ({
            title: part.name,
            cards: cards.filter((card) => inPart(card, part.id)),
          })),
          { title: "No part", cards: cards.filter((card) => card.part === null) },
        ].filter((group) => group.cards.length > 0)
      : [...new Set(cards.map((card) => card.area))].map((area) => ({
          title: area,
          cards: cards.filter((card) => card.area === area),
        }));
  const open = cards.filter((card) => {
    const shown = records.get(card.record);
    return shown?.confirmable === true;
  }).length;
  const unseen = cards.filter((card) => !card.seen).length;
  const row = (card: Card) => {
    const shown = records.get(card.record);
    const standing = standingOf(card, shown);
    return (
      <li key={card.id} id={`beside-${card.id}`} data-open={picked === card.id || undefined}>
        <button
          type="button"
          class="recorded-row"
          data-tone={standing.tone}
          aria-expanded={picked === card.id}
          onClick={() => onPick(picked === card.id ? null : card.id)}
        >
          <standing.icon size={14} aria-label={standing.title} />
          <span>{shown?.level1.title ?? ""}</span>
          {!card.seen && <span class="fresh">New</span>}
        </button>
        {picked === card.id && shown && (
          <RecordDetail project={chat.project} item={card} shown={shown} onChanged={onChanged} />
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
            {group.title} <span class="meta">{group.cards.length}</span>
          </h3>
          <ul class="recorded-rows">{group.cards.map(row)}</ul>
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
