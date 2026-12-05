import { useShape } from "../context.ts";
import { HOWS } from "../words.ts";
import { startsOf } from "./tags.ts";

// Where paths through the code start: each entry with the names it calls first, which open where
// they are defined.
export function Starts({ go }: { readonly go: (key: string) => void }) {
  const { plan, graph } = useShape();
  const starts = startsOf(plan.shape.entries, (ref) => {
    const found = graph.resolve(ref);
    return "target" in found && found.target.side === "own" ? found.target.key : null;
  });
  if (starts.length === 0) return null;
  return (
    <section class="code-starts" aria-label="Where paths start">
      <h3 class="label">Where paths start</h3>
      <ul>
        {starts.map((start) => (
          <li key={start.name}>
            <span class="tag">{HOWS[start.how]}</span>
            <code>{start.name}</code>
            {start.targets.length > 0 && ": "}
            {start.targets.map((key, at) => (
              <span key={key}>
                {at > 0 && ", "}
                <button type="button" class="code-type" data-link onClick={() => go(key)}>
                  {graph.names.get(key)?.bare ?? key}
                </button>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
