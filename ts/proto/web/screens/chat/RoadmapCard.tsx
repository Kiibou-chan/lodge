import { FEATURES } from "../../../shared/roadmapCalls.ts";
import { FEATURE_ROADMAP } from "../../../shared/roadmaps.ts";
import { answerProposal, checkAgain } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { useAction } from "../../parts/useAction.ts";
import { partNouns, roadmapName } from "../roadmap/roadmapWords.ts";
import type { ChatView, Proposed } from "./view.ts";

// The element the chat's line on a roadmap proposal leads to.
export const ROADMAP_CARD = "roadmap-card";

interface Props {
  readonly chat: ChatView;
  readonly onChanged: () => void;
  // Drawn pinned over the message field, where the window is too narrow for the side: folded to
  // one line until it is opened.
  readonly pinned?: { readonly open: boolean; readonly onOpen: (open: boolean) => void };
}
// The roadmap while it forms, beside the chat: the parts the session has named, in order and as
// they stand now, and what each still waits for. Once the session has proposed it and nothing is
// open, the person's go is given here. Nothing where no part waits for that go. It shows the
// roadmap the chat works on: the one a proposal waits for, else the one the session last named a
// part of.
export function RoadmapCard({ chat, onChanged, pinned }: Props) {
  const action = useAction("Your answer was not saved");
  const { roadmaps, waits, waitsOn } = chat.roadmap;
  const named = chat.roadmap.parts.filter((part) => part.state === "proposed");
  const on = waits !== null ? waitsOn : (named.at(-1)?.roadmap ?? FEATURES);
  const shown = roadmaps.list.find((each) => each.id === on) ?? FEATURE_ROADMAP;
  const rework = shown.kind === "rework";
  const [one, many] = partNouns(shown);
  const parts = named.filter((part) => part.roadmap === on);
  const proposal = chat.items.find(
    (item): item is Proposed =>
      item.kind === "action" &&
      item.operation === "roadmap" &&
      item.state === "asks" &&
      (waits === null || item.id === waits),
  );
  if (parts.length === 0) return null;
  // A part's points that nothing has settled: those asked now, or those that wait for its plan.
  const open = (part: string, waits: boolean) =>
    chat.points.filter(
      (point) => point.part === part && point.state !== "settled" && point.waits === waits,
    ).length;
  const run = (what: () => Promise<unknown>) =>
    action.run(async () => {
      await what();
      onChanged();
    });
  const held = proposal?.running
    ? "Answer after the session’s turn has finished."
    : proposal?.blocked
      ? `Answer the open points first: the answers may change the ${many}.`
      : null;
  const standing = `${proposal ? "Proposed" : "Draft"} · ${count(parts.length, one, many)}`;
  const title = rework ? roadmapName(shown) : "Roadmap";
  const body = (
    <>
      {rework && <p>{shown.text}</p>}
      {!proposal && <p class="meta">The session proposes it when no point is open.</p>}
      <ol class="roadmap-card-parts">
        {parts.map((part, at) => (
          <li key={part.id}>
            <span class="part-number">{at + 1}</span>
            <div>
              <strong>{part.name}</strong>
              {part.mock && <span class="tag">Needs a mock</span>}
              <p class="meta">{part.text}</p>
              {open(part.id, false) > 0 && (
                <p class="meta">{count(open(part.id, false), "open point")}</p>
              )}
              {open(part.id, true) > 0 && (
                <p class="meta">
                  {count(open(part.id, true), "point")} asked when the {one} is planned
                </p>
              )}
              <PartNotes notes={part.notes} />
            </div>
          </li>
        ))}
      </ol>
      {proposal && (
        <>
          <p>{proposal.text}</p>
          <p class="meta">
            {rework
              ? "The stages are added to the rework’s roadmap in Overview. No plan is created yet. Once you set up the rework, building the features is held until each stage is built or dropped."
              : "The parts go on the roadmap in Overview. No plan is created yet."}
            {proposal.waiting > 0 &&
              ` ${count(proposal.waiting, "open point")} ${proposal.waiting === 1 ? "is asked when its part is" : "are asked when their parts are"} planned.`}
          </p>
          {proposal.changed > 0 && (
            <p class="meta">
              <span class="tag">Changed since the check</span> {count(proposal.changed, "change")}{" "}
              to its parts
            </p>
          )}
          {held ? (
            <p class="meta">{held}</p>
          ) : (
            <span class="button-row">
              <Button
                variant="primary"
                disabled={action.pending}
                onClick={() => void run(() => answerProposal(chat.project, proposal.id, true))}
              >
                {rework ? "Set up the rework" : "Set up the roadmap"}
              </Button>
              <Button
                disabled={action.pending}
                onClick={() => void run(() => answerProposal(chat.project, proposal.id, false))}
              >
                Not now
              </Button>
              {proposal.changed > 0 && (
                <Button
                  disabled={action.pending}
                  onClick={() => void run(() => checkAgain(chat.project, "roadmap", proposal.id))}
                >
                  Check again
                </Button>
              )}
            </span>
          )}
        </>
      )}
      <Failure of={action} />
    </>
  );
  const tone = proposal ? "start" : undefined;
  if (pinned)
    return (
      <details
        class="roadmap-card roadmap-pinned"
        data-tone={tone}
        open={pinned.open}
        onToggle={(event) => pinned.onOpen(event.currentTarget.open)}
      >
        <summary>
          <span class="label">{title}</span> <span class="meta">{standing}</span>
        </summary>
        {body}
      </details>
    );
  return (
    <section class="roadmap-card" id={ROADMAP_CARD} data-tone={tone}>
      <h2 class="label">{title}</h2>
      <p class="meta">{standing}</p>
      {body}
    </section>
  );
}
