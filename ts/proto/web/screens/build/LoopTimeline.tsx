import { useState } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { ZoomPan } from "../../parts/drawing/ZoomPan.tsx";
import { Fold } from "../../parts/Fold.tsx";
import type { FileDiff } from "./diff.ts";
import { type Fix, type MarkKind, type TimeMark, timelineOf } from "./timeline.ts";

const LINE = 62;
const PAD = 20;
const HEIGHT = 120;
// The shortest a fix's bar is drawn, so that its word fits.
const FIX_LEAST = 30;
const KINDS: readonly MarkKind[] = ["read", "write", "run", "failed", "call", "checkpoint"];
const KIND_WORDS: Readonly<Record<MarkKind | "finding" | "fix", string>> = {
  read: "Read",
  write: "Wrote",
  run: "Ran",
  failed: "Ran, and it failed",
  call: "Told lodge",
  checkpoint: "Checkpoint",
  finding: "Findings",
  fix: "Fix after findings",
};

function Glyph({
  kind,
  x,
  y,
}: {
  readonly kind: MarkKind;
  readonly x: number;
  readonly y: number;
}) {
  switch (kind) {
    case "read":
      return <circle class="tl-read" cx={x} cy={y} r={2.5} />;
    case "write":
      return <rect class="tl-write" x={x - 4} y={y - 4} width={8} height={8} />;
    case "run":
    case "failed":
      return (
        <path
          class={`tl-${kind}`}
          d={`M ${x - 4.5} ${y + 4} L ${x} ${y - 5} L ${x + 4.5} ${y + 4} Z`}
        />
      );
    case "call":
      return <circle class="tl-call" cx={x} cy={y} r={3.5} />;
    case "checkpoint":
      return (
        <path
          class="tl-checkpoint"
          d={`M ${x} ${y - 9} L ${x + 9} ${y} L ${x} ${y + 9} L ${x - 9} ${y} Z`}
        />
      );
  }
}

function MarkAt({ mark }: { readonly mark: TimeMark }) {
  const x = mark.x + PAD;
  return (
    <g>
      <title>{mark.text}</title>
      <Glyph kind={mark.kind} x={x} y={LINE} />
      {mark.found > 0 && (
        <g class="tl-finding">
          <line x1={x} x2={x} y1={LINE - 10} y2={LINE - 26} />
          <circle cx={x} cy={LINE - 35} r={9} />
          <text x={x} y={LINE - 31} text-anchor="middle">
            {mark.found}
          </text>
        </g>
      )}
    </g>
  );
}

const clock = (at: string) =>
  new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

function FixDetail({
  fix,
  diffs,
}: {
  readonly fix: Fix;
  readonly diffs: ReadonlyMap<string, FileDiff>;
}) {
  return (
    <div class="tl-fix-detail">
      <p class="label">What the findings sent back</p>
      <ul>
        {fix.findings.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <p class="label">What the fix changed</p>
      {fix.files.length === 0 ? (
        <p class="meta">No file: the builder answered without a change.</p>
      ) : (
        <ul>
          {fix.files.map((path) => {
            const diff = diffs.get(path);
            return (
              <li key={path}>
                <code>{path}</code>
                {diff ? (
                  <>
                    <span class="meta">
                      {" "}
                      +{diff.added} −{diff.removed} in the step's commit
                    </span>
                    <Fold name={`fix-diff/${path}`} class="build-diff">
                      <summary class="meta">The step's diff of this file</summary>
                      <pre class="build-output">{diff.text}</pre>
                    </Fold>
                  </>
                ) : (
                  <span class="meta"> not in a commit yet</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// The marks the line shows, and nothing it does not.
function Legend({
  kinds,
  found,
  fixed,
}: {
  readonly kinds: readonly MarkKind[];
  readonly found: boolean;
  readonly fixed: boolean;
}) {
  return (
    <p class="tl-legend meta">
      {kinds.map((kind) => (
        <span key={kind}>
          <svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden="true">
            <Glyph kind={kind} x={0} y={0} />
          </svg>
          {KIND_WORDS[kind]}
        </span>
      ))}
      {found && (
        <span>
          <svg width="18" height="18" viewBox="-9 -9 18 18" aria-hidden="true" class="tl-finding">
            <circle cx={0} cy={0} r={8} />
          </svg>
          {KIND_WORDS.finding}
        </span>
      )}
      {fixed && (
        <span>
          <svg width="26" height="14" viewBox="0 0 26 14" aria-hidden="true" class="tl-fix">
            <rect x={0.5} y={0.5} width={25} height={13} rx={6.5} />
          </svg>
          {KIND_WORDS.fix}, which opens what it changed
        </span>
      )}
    </p>
  );
}

interface Props {
  readonly view: BuildView;
  readonly diffs: ReadonlyMap<string, FileDiff>;
}
// What the builder did, in order on one line of time: reads, writes, runs, and checkpoints, with
// how many findings each checkpoint had above it and each fix below, from the findings to the
// checkpoint after; a fix opens what it changed.
export function LoopTimeline({ view, diffs }: Props) {
  const { ref, width: room } = useWidth<HTMLDivElement>();
  const { marks, fixes, width } = timelineOf(view, room - PAD * 2);
  const [open, setOpen] = useState<number | null>(null);
  if (marks.length === 0)
    return <p class="meta">The builder has not read or written anything yet.</p>;
  const shown = open === null ? undefined : fixes[open];
  return (
    <div class="loop-timeline" ref={ref}>
      <ZoomPan room={room} width={width + PAD * 2} height={HEIGHT}>
        <svg width={width + PAD * 2} height={HEIGHT} aria-label="What the builder did, in order">
          <line class="tl-axis" x1={PAD} x2={width + PAD} y1={LINE} y2={LINE} />
          <text class="tl-time" x={PAD} y={HEIGHT - 4}>
            {clock(view.began)}
          </text>
          {view.ended && (
            <text class="tl-time" x={width + PAD} y={HEIGHT - 4} text-anchor="end">
              {clock(view.ended)}
            </text>
          )}
          {fixes.map((fix, at) => (
            // biome-ignore lint/a11y/useSemanticElements: SVG has no button element.
            <g
              key={`${fix.from}`}
              class="tl-fix"
              role="button"
              tabIndex={0}
              aria-pressed={open === at}
              aria-label={`Fix after findings: ${fix.files.join(", ") || "no file changed"}`}
              onClick={() => setOpen(open === at ? null : at)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") setOpen(open === at ? null : at);
              }}
            >
              <rect
                x={fix.from + PAD}
                y={LINE + 14}
                width={Math.max(fix.to - fix.from, FIX_LEAST)}
                height={18}
                rx={9}
              />
              <text x={fix.from + PAD + 7} y={LINE + 27}>
                Fix
              </text>
            </g>
          ))}
          {marks.map((mark) => (
            <MarkAt key={`${mark.kind}/${mark.x}`} mark={mark} />
          ))}
        </svg>
      </ZoomPan>
      <Legend
        kinds={KINDS.filter((kind) => marks.some((mark) => mark.kind === kind))}
        found={marks.some((mark) => mark.found > 0)}
        fixed={fixes.length > 0}
      />
      {shown && <FixDetail fix={shown} diffs={diffs} />}
    </div>
  );
}
