import { useState } from "preact/hooks";
import { Link } from "wouter-preact";
import { type Lane, readLanes } from "../../api/lanes.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { usePolled } from "../../parts/useLoad.ts";
import { useNow } from "../../parts/useNow.ts";
import { useScope } from "../../state/scope.ts";
import { BarDetail } from "./BarDetail.tsx";
import { type Chosen, LaneChart, type Row } from "./LaneChart.tsx";
import { Legend } from "./Legend.tsx";
import { WindowTools } from "./WindowTools.tsx";
import { type SpanId, spanOf, type Window, windowOf } from "./window.ts";

const POLL_MS = 2000;
// Beyond this many lanes the idle ones are hidden until she shows them.
const MANY = 8;

const inWindow = (lane: Lane, window: Window, now: number) =>
  lane.bars.some((bar) => {
    const to = bar.to === null ? now : Date.parse(bar.to);
    return to >= window.from && Date.parse(bar.from) <= window.to;
  });
// The rows of the chart: under each project's heading where all projects show.
function rowsOf(lanes: readonly Lane[], grouped: boolean): Row[] {
  if (!grouped) return lanes.map((lane) => ({ kind: "lane", lane }));
  const projects = [...new Set(lanes.map((lane) => lane.project))];
  return projects.flatMap((project): Row[] => [
    { kind: "project", project },
    ...lanes
      .filter((lane) => lane.project === project)
      .map((lane): Row => ({ kind: "lane", lane })),
  ]);
}

function Lanes({ scope }: { readonly scope: string | null }) {
  const loaded = usePolled(
    () => readLanes(scope),
    [scope],
    POLL_MS,
    true,
    "The lanes did not load",
  );
  const [span, setSpan] = useRemembered<SpanId>("span", "6h");
  const [hide, setHide] = useRemembered<boolean | null>("hide-idle", null);
  const [end, setEnd] = useState<number | null>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const now = useNow(5000);
  if (loaded.error && !loaded.data) return <Failure of={loaded} page />;
  const lanes = loaded.data;
  if (!lanes) return null;
  if (lanes.length === 0)
    return (
      <p class="empty">
        Each session shows here as a lane once one has worked: the project's chat, a plan's chat, a
        builder, or a check. <Link href="/chat">Start in the chat</Link>
      </p>
    );
  const window = windowOf(spanOf(span), end, now);
  const hidden = hide ?? lanes.length > MANY;
  const shown = lanes.filter(
    (lane) =>
      !hidden || lane.key === lit || lane.state.kind !== "idle" || inWindow(lane, window, now),
  );
  const lane = chosen ? lanes.find((each) => each.key === chosen.lane) : undefined;
  const bar = chosen && lane ? lane.bars[chosen.bar] : undefined;
  const jump = (key: string) => {
    const target = lanes.find((each) => each.key === key);
    setLit(key);
    const open = target?.bars.findIndex((each) => each.to === null) ?? -1;
    setChosen(open >= 0 ? { lane: key, bar: open } : null);
  };
  return (
    <>
      <WindowTools
        span={span}
        onSpan={setSpan}
        live={end === null}
        onMove={(by) => setEnd(window.to + by * spanOf(span) * 0.5)}
        onNow={() => setEnd(null)}
        hidden={hidden}
        onHidden={setHide}
        hiddenCount={lanes.length - shown.length}
      />
      <Legend />
      <LaneChart
        rows={rowsOf(shown, scope === null)}
        window={window}
        now={now}
        chosen={chosen}
        lit={lit}
        onPick={(picked) => {
          const target = lanes.find((each) => each.key === picked.lane)?.bars[picked.bar];
          if (target?.kind === "session" && target.to === null) return jump(target.on);
          setLit(null);
          setChosen(picked);
        }}
        onPan={(to) => setEnd(to >= now ? null : to)}
      />
      {lane && bar && (
        <BarDetail lane={lane} bar={bar} now={now} onJump={jump} onChanged={loaded.reload} />
      )}
    </>
  );
}

// What runs now: every session as a lane over time, in one project or in all of them.
export function RunningScreen() {
  const scope = useScope();
  return (
    <section class="screen running-screen">
      <header class="screen-head">
        <h1>Running</h1>
      </header>
      <Memory key={scope ?? ""} at={`running/${scope ?? ""}`}>
        <Lanes scope={scope} />
      </Memory>
    </section>
  );
}
