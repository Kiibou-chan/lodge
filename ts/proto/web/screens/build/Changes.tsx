import type { BuildView, Change } from "../../../shared/build.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import type { FileDiff } from "./diff.ts";

const AGAINST: Readonly<Record<Change["against"], string>> = {
  shape: "In the shape",
  own: "The builder's own",
  test: "Test",
  outside: "Not in the shape",
};

interface Props {
  readonly view: BuildView;
  // Each file's diff from the step's commits; empty before the step is committed.
  readonly diffs: ReadonlyMap<string, FileDiff>;
}
// The files the build wrote, against the shape of the code, each with its diff where the step's
// commit holds it.
export function Changes({ view, diffs }: Props) {
  if (view.changes.length === 0) return null;
  return (
    <section class="build-section build-read">
      <h2>Changes against the shape of the code</h2>
      <ul class="build-changes">
        {view.changes.map((change) => {
          const diff = diffs.get(change.path);
          return (
            <li key={change.path} data-against={change.against}>
              <div class="build-change-head">
                <code>{change.path}</code>
                <span class="meta">
                  {change.lines === null ? "removed" : count(change.lines, "line")}
                  {diff && ` · +${diff.added} −${diff.removed}`}
                </span>
                <span class="tag">{AGAINST[change.against]}</span>
                <SayAbout
                  about={{ key: `file-${change.path}`, label: "File", text: change.path }}
                />
              </div>
              {diff && (
                <Fold name={`diff/${change.path}`} class="build-diff">
                  <summary class="meta">Its diff</summary>
                  <pre class="build-output">{diff.text}</pre>
                </Fold>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
