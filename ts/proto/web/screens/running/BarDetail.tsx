import { Link } from "wouter-preact";
import { stopBuilding } from "../../api/builds.ts";
import { stopTurn } from "../../api/chat.ts";
import type { Bar, Lane, LaneCall } from "../../api/lanes.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { callDone } from "../chat/turnWords.ts";
import { AskRow } from "./AskRow.tsx";
import { lanePath } from "./paths.ts";
import { clock, lengthOf } from "./window.ts";

// What a builder's lines read as; a session's calls read as the chat's list of steps does.
const BUILDER: Readonly<Record<string, string>> = {
  build: "Started building",
  wrote: "Wrote",
  built: "Built it",
  asks: "Asked you",
  failed: "Did not finish",
  stopped: "Was stopped",
  reopened: "Was opened again",
};
const wordsOf = (call: LaneCall) => BUILDER[call.tool] ?? callDone(call.tool);

interface Props {
  readonly lane: Lane;
  readonly bar: Bar;
  readonly now: number;
  // Shows the lane that this one waits for.
  readonly onJump: (lane: string) => void;
  readonly onChanged: () => void;
}

function Calls({ calls }: { readonly calls: readonly LaneCall[] }) {
  if (calls.length === 0) return <p class="meta">No call of the session is on record here.</p>;
  return (
    <ol class="bar-calls">
      {calls.map((call, index) => (
        <li key={`${call.at}-${index}`}>
          <time class="meta">{clock(call.at)}</time>
          <span>
            {wordsOf(call)}
            {call.target !== "" && <span class="bar-target">{call.target}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

// The bar she picked: what the session did in it call by call, what waits for her with its
// buttons, or what the session waits for.
export function BarDetail({ lane, bar, now, onJump, onChanged }: Props) {
  const stop = useAction("The session was not stopped");
  const end = bar.to === null ? now : Date.parse(bar.to);
  const length = lengthOf(end - Date.parse(bar.from));
  const when =
    bar.to === null
      ? `Since ${clock(bar.from)}, ${length}`
      : bar.to === bar.from
        ? clock(bar.from)
        : `${clock(bar.from)} to ${clock(bar.to)}, ${length}`;
  const halt = () =>
    void stop.run(async () => {
      if (bar.kind === "work" && bar.step) {
        if (!("run" in bar) || typeof bar.run !== "string")
          throw new Error("This build has changed. Reload the page and try again.");
        await stopBuilding(lane.project, bar.step, bar.run);
      } else await stopTurn(lane.project, lane.of);
      onChanged();
    });
  return (
    <section class="bar-detail" aria-label="What happened in this stretch">
      <header>
        <Link href={lanePath(lane)}>{lane.name}</Link>
        <span class="meta">{when}</span>
      </header>
      {bar.kind === "work" && (
        <>
          <p>{bar.text}</p>
          <Calls calls={bar.calls} />
          {bar.to === null && (
            <div class="bar-acts">
              <Button disabled={stop.pending} onClick={halt}>
                Stop
              </Button>
              <Failure of={stop} />
            </div>
          )}
        </>
      )}
      {bar.kind === "author" && (
        <ul class="bar-asks">
          {bar.asks.map((ask) => (
            <AskRow
              key={"id" in ask ? ask.id : ask.step}
              lane={lane}
              ask={ask}
              open={bar.to === null}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}
      {bar.kind === "session" && (
        <>
          <p>{bar.text}</p>
          <div class="bar-acts">
            <Button onClick={() => onJump(bar.on)}>Show what it waits for</Button>
          </div>
        </>
      )}
    </section>
  );
}
