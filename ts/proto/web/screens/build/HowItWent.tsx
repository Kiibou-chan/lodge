import type { BuildEntry, BuildView, Stretch } from "../../../shared/build.ts";
import { Age } from "../../parts/Age.tsx";
import { count, listed } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import { CheckLine } from "./CheckLine.tsx";
import { pointWords } from "./words.ts";

type Plain = Extract<Stretch, { kind: "plain" }>;

// One plain entry: a read, a write, a command with the end of its output, or a call to lodge.
function EntryLine({
  entry,
  output,
}: {
  readonly entry: BuildEntry;
  readonly output?: BuildEntry;
}) {
  switch (entry.kind) {
    case "read":
      return <li class="meta">Read {entry.path}</li>;
    case "search":
      return <li class="meta">Searched for {entry.path}</li>;
    case "write":
      return <li>Wrote {entry.path}</li>;
    case "command":
      return (
        <li>
          Ran <code>{entry.command.split("\n")[0]}</code>
          {output?.kind === "output" && (
            <Fold name={`output/${entry.use}`} class="build-ran">
              <summary class="meta">{output.failed ? "It failed" : "Its output"}</summary>
              <pre class="build-output">{output.text || "(no output)"}</pre>
            </Fold>
          )}
        </li>
      );
    case "choice":
      return (
        <li>
          Chose: {entry.text} <span class="meta">({entry.why})</span>
          {entry.dropped.map((each) => (
            <p key={each.text} class="meta">
              Dropped: {each.text} ({each.why})
            </p>
          ))}
        </li>
      );
    case "result":
      return <li>Said what exists now and how to see it</li>;
    case "starts-with":
      return (
        <li>
          Said the project starts with <code>{entry.command}</code> at {entry.address}
        </li>
      );
    case "tests-with":
      return (
        <li>
          Said the tests run with <code>{entry.command}</code>
        </li>
      );
    default:
      return null;
  }
}

// The reads, writes, and commands between two checkpoints, folded to one line.
function PlainStretch({ stretch, at }: { readonly stretch: Plain; readonly at: number }) {
  const outputs = new Map(
    stretch.entries.flatMap((entry) =>
      entry.kind === "output" ? [[entry.use, entry] as const] : [],
    ),
  );
  const shown = stretch.entries.filter((entry) => entry.kind !== "output");
  const of = (kinds: readonly string[]) =>
    shown.filter((entry) => kinds.includes(entry.kind)).length;
  const parts = [
    of(["read", "search"]) > 0 && count(of(["read", "search"]), "read"),
    of(["write"]) > 0 && count(of(["write"]), "write"),
    of(["command"]) > 0 && count(of(["command"]), "command"),
    of(["choice"]) > 0 && count(of(["choice"]), "choice"),
  ].filter((each): each is string => typeof each === "string");
  const first = stretch.entries[0];
  return (
    <li class="build-plain">
      <Fold name={`plain/${at}`}>
        <summary class="meta">
          {parts.length > 0 ? listed(parts) : "Calls to lodge"}
          {first && (
            <>
              {" · "}
              <Age at={first.at} ago />
            </>
          )}
        </summary>
        <ul>
          {shown.map((entry, index) => (
            <EntryLine
              key={`${entry.at}/${index}`}
              entry={entry}
              {...(entry.kind === "command" && outputs.has(entry.use)
                ? { output: outputs.get(entry.use) as BuildEntry }
                : {})}
            />
          ))}
        </ul>
      </Fold>
    </li>
  );
}

// "How it went": each checkpoint as a block with its checks, findings, and answers, and the plain
// work folded between them.
export function HowItWent({ view, open }: { readonly view: BuildView; readonly open: boolean }) {
  return (
    <Fold name="how" open={open} class="build-section build-how build-read">
      <summary>
        <h2>How it went</h2>
      </summary>
      {view.stretches.length === 0 && (
        <p class="meta">The builder has not read or written anything yet.</p>
      )}
      <ol class="build-stretches">
        {view.stretches.map((stretch, at) =>
          stretch.kind === "plain" ? (
            <PlainStretch key={`plain/${at}`} stretch={stretch} at={at} />
          ) : (
            <li key={stretch.entry.id} class="build-point">
              <p class="build-point-head">
                <strong>
                  {pointWords(stretch.entry.point, stretch.entry.thing, stretch.entry.round)}
                </strong>
                {stretch.entry.own && <span class="tag">Not in the shape</span>}
                <Age at={stretch.entry.at} ago />
              </p>
              {stretch.entry.files.length > 0 && (
                <p class="meta">{stretch.entry.files.join(", ")}</p>
              )}
              {stretch.checks.length === 0 ? (
                <p class="meta">lodge checks it now.</p>
              ) : (
                <ul class="build-checks">
                  {stretch.checks.map((check) => (
                    <CheckLine
                      key={check.check}
                      check={check}
                      answers={answersAfter(view, stretch.entry.id)}
                    />
                  ))}
                </ul>
              )}
            </li>
          ),
        )}
      </ol>
    </Fold>
  );
}

// The builder's answers to a checkpoint's findings, which it gave at the checkpoint's next call.
function answersAfter(view: BuildView, id: string): Readonly<Record<string, string>> {
  const points = view.stretches.flatMap((each) => (each.kind === "checkpoint" ? [each.entry] : []));
  const at = points.findIndex((point) => point.id === id);
  const point = points[at];
  const next = points
    .slice(at + 1)
    .find((each) => point && each.point === point.point && each.thing === point.thing);
  return next?.answers ?? {};
}
