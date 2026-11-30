import { Zap } from "lucide-preact";
import type { Shown } from "../../api/records.ts";
import { count } from "../../parts/count.ts";
import { RecordDetail } from "./RecordDetail.tsx";
import { standingOf } from "./standing.ts";
import type { Recorded as Card, ChatView, Proposed } from "./view.ts";

const PROPOSAL: Readonly<Record<Proposed["state"], string>> = {
  asks: "Waiting for your answer",
  done: "Done",
  declined: "Not done",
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
// Everything the chat produced: its records by area, each with how far it stands, and the work
// it proposed. A record's row opens the record in place, with its threads.
export function Recorded({ chat, records, picked, onPick, onGo, onChanged }: Props) {
  const cards = chat.items
    .filter((item) => item.kind === "record")
    .filter((card) => !card.replaced);
  const proposals = chat.items.filter((item) => item.kind === "action");
  const areas = [...new Set(cards.map((card) => card.area))];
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
      {areas.map((area) => (
        <section key={area}>
          <h3>{area}</h3>
          <ul class="recorded-rows">{cards.filter((card) => card.area === area).map(row)}</ul>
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
