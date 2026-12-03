import { useState } from "preact/hooks";
import { readRules, type Traced, type TracedOf } from "../../api/debug.ts";
import { elapsed } from "../../parts/elapsed.ts";
import { stamp } from "../../parts/stamp.ts";

// The chat's own tools carry the name of the tool server that offers them.
const OWN = /^mcp__lodge__/u;
const HINT_LENGTH = 90;
// The arguments that say best what a call is about, the first that it has.
const TELLING = ["title", "name", "text", "query", "url", "path", "point", "part", "record"];
function hintOf(input: Readonly<Record<string, unknown>>): string {
  const value = TELLING.map((key) => input[key]).find((each) => typeof each === "string");
  if (typeof value !== "string") {
    // A call that only carries a list says how long the list is.
    const list = Object.entries(input).find(([, each]) => Array.isArray(each));
    return list ? `${(list[1] as unknown[]).length} ${list[0]}` : "";
  }
  const text = value.replaceAll("\n", " ");
  return text.length > HINT_LENGTH ? `${text.slice(0, HINT_LENGTH)}…` : text;
}
const cost = (dollars: number) => `$${dollars.toFixed(2)}`;

// The instruction text a turn ran under, read once it is unfolded.
function Rules({ rules }: { readonly rules: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <details
      onToggle={(event) => {
        if (!event.currentTarget.open || text !== null) return;
        readRules(rules).then(
          (read) => setText(read.text ?? "The instructions of this turn were not kept."),
          () => setText("The instructions did not load."),
        );
      }}
    >
      <summary>Instructions of this turn</summary>
      <pre>{text ?? "Loading…"}</pre>
    </details>
  );
}

function Call({
  use,
  result,
}: {
  readonly use: TracedOf<"use">;
  readonly result: TracedOf<"result"> | undefined;
}) {
  const hint = hintOf(use.input);
  return (
    <details data-failed={result?.failed === true || undefined}>
      <summary>
        Called <code>{use.name.replace(OWN, "")}</code>
        {hint !== "" && <span class="debug-hint"> {hint}</span>}
        {result?.failed === true && <span class="debug-hint"> · Refused</span>}
        {!result && <span class="debug-hint"> · No answer yet</span>}
      </summary>
      <h3>Sent</h3>
      <pre>{JSON.stringify(use.input, null, 1)}</pre>
      {result && (
        <>
          <h3>{result.failed ? "Refused with" : "Answered with"}</h3>
          <pre>{result.text === "" ? "Nothing" : result.text}</pre>
        </>
      )}
    </details>
  );
}

const CHECKED = {
  record: "Record in your words",
  point: "Open point",
  reply: "Reply",
  assumed: "Record the session made",
  entries: "Record entries",
  merged: "Merged record",
} as const;
const ENDED = {
  clean: "Found nothing",
  found: "Found something",
  failed: "Could not run",
} as const;

function Checked({ entry }: { readonly entry: TracedOf<"checked"> }) {
  const what = entry.of === "reply" ? "" : ` “${entry.title}”`;
  return (
    <details open={entry.outcome !== "clean"}>
      <summary>
        Automatic check ended · {CHECKED[entry.of]}
        {what}
        <span class="debug-hint">
          {" "}
          · {ENDED[entry.outcome]}
          {entry.waits && " · Waiting for your answer"}
        </span>
      </summary>
      <pre>{entry.about}</pre>
      {entry.findings.map((found) => (
        <pre>{found.reasoning ? `Reasoning: ${found.text}` : found.text}</pre>
      ))}
    </details>
  );
}

function Entry({ entry, results }: { readonly entry: Traced } & Pick<Props, "results">) {
  switch (entry.kind) {
    case "turn":
      return (
        <details>
          <summary>
            Turn started
            <span class="debug-hint">
              {" "}
              · {entry.resumed ? "Continues the session’s conversation" : "New conversation"}
            </span>
          </summary>
          <h3>Given to the session</h3>
          <pre>{entry.prompt}</pre>
          <Rules rules={entry.rules} />
        </details>
      );
    case "thinking":
      return (
        <details open>
          <summary>Thought, as a summary</summary>
          <pre>{entry.text}</pre>
        </details>
      );
    case "text":
      return (
        <details open>
          <summary>Wrote outside a call</summary>
          <pre>{entry.text}</pre>
        </details>
      );
    case "use":
      return <Call use={entry} result={results.get(entry.id)} />;
    case "end":
      return (
        <p>
          Turn ended
          {entry.ms !== null && ` after ${elapsed(entry.ms)}`}
          {entry.cost !== null && ` · Cost ${cost(entry.cost)}`}
        </p>
      );
    case "failed":
      return (
        <details open data-failed>
          <summary>Turn failed</summary>
          <pre>{entry.text}</pre>
        </details>
      );
    case "checked":
      return <Checked entry={entry} />;
    case "check":
      return (
        <details>
          <summary>
            Automatic check asked a model
            <span class="debug-hint"> · Took {elapsed(entry.ms)}</span>
          </summary>
          <h3>Asked</h3>
          <pre>{entry.prompt}</pre>
          {entry.thinking.map((text) => (
            <>
              <h3>Thought, as a summary</h3>
              <pre>{text}</pre>
            </>
          ))}
          <h3>Answered with</h3>
          <pre>{entry.answer.trim() === "" ? "Nothing" : entry.answer}</pre>
        </details>
      );
    default:
      return null;
  }
}

interface Props {
  readonly entries: readonly Traced[] | undefined;
  readonly results: ReadonlyMap<string, TracedOf<"result">>;
}
// What the models did between two entries of the chat, in the order it happened: the debug view.
export function DebugRun({ entries, results }: Props) {
  if (!entries || entries.length === 0) return null;
  return (
    <li class="debug-run">
      <span class="label">Debug</span>
      <ol>
        {entries.map((entry, index) => (
          <li key={`${entry.at}-${index}`} title={stamp(entry.at)}>
            <Entry entry={entry} results={results} />
          </li>
        ))}
      </ol>
    </li>
  );
}
