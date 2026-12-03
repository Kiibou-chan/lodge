import type { BuildView, Change } from "../../../shared/build.ts";
import { count } from "../../parts/count.ts";

const AGAINST: Readonly<Record<Change["against"], string>> = {
  shape: "In the shape",
  own: "The builder's own",
  test: "Test",
  outside: "Not in the shape",
};

// The diff of one file a build wrote. lodge keeps no versions of a project's files yet, so there
// is none; the files and their lengths stand in.
const diffOf = (_change: Change): string | null => null;

// The files the build wrote, against the shape of the code.
export function Changes({ view }: { readonly view: BuildView }) {
  if (view.changes.length === 0) return null;
  return (
    <section class="build-section">
      <h2>Changes against the shape of the code</h2>
      <ul class="build-changes">
        {view.changes.map((change) => {
          const diff = diffOf(change);
          return (
            <li key={change.path} data-against={change.against}>
              <code>{change.path}</code>
              <span class="meta">
                {change.lines === null ? "removed" : count(change.lines, "line")}
              </span>
              <span class="tag">{AGAINST[change.against]}</span>
              {diff !== null && <pre class="build-output">{diff}</pre>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
