import { useMemo } from "preact/hooks";
import { type PathNode, pathsOf, shapeFindings } from "../../../shared/shapePaths.ts";
import { listed } from "../../parts/count.ts";
import { inStep, touching, useShape } from "./context.ts";
import { HOWS, placeOf } from "./words.ts";

const HOW_WORDS = { starts: null, uses: null, takes: "takes", returns: "returns" } as const;

function Node({ node }: { readonly node: PathNode }) {
  const shape = useShape();
  const { graph, pick, setPick, step } = shape;
  const name = graph.names.get(node.key);
  if (!name) return null;
  const picked = pick?.kind === "name" && pick.key === node.key;
  const how = HOW_WORDS[node.how];
  return (
    <li>
      <button
        type="button"
        class="shape-chip"
        title={placeOf(name)}
        aria-pressed={picked}
        data-near={touching(shape).has(node.key) || undefined}
        data-step={(step !== "all" && inStep(step, name.step)) || undefined}
        onClick={() => setPick(picked ? null : { kind: "name", key: node.key })}
      >
        {how && <span class="meta">{how} </span>}
        <code>{name.bare}</code>
      </button>
      {node.again && <span class="meta"> shown above</span>}
      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <Node key={child.key} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

// For each entry, the tree of names it reaches, headed by how it starts and the lines of the
// contract it serves.
export function ShapePaths() {
  const { graph, plan, checked } = useShape();
  const { paths, unreached, empty } = useMemo(
    () => pathsOf(graph, plan.shape.entries),
    [graph, plan.shape.entries],
  );
  // Said by the plan check where the page shows its findings.
  const unserved = useMemo(
    () => (checked ? [] : shapeFindings(plan, graph).lines),
    [plan, graph, checked],
  );
  const contract = plan.contract.lines;
  const bare = (key: string) => graph.names.get(key)?.bare ?? key;
  return (
    <div class="shape-paths">
      {paths.map((path) => (
        <section key={path.entry.name} class="shape-path">
          <header>
            <span class="tag">{HOWS[path.entry.how]}</span> <code>{path.entry.name}</code>
          </header>
          {(path.entry.lines ?? []).length > 0 && (
            <ol class="shape-path-lines">
              {(path.entry.lines ?? []).map((line) => (
                <li key={line} value={line}>
                  {contract[line - 1]?.text ?? `Line ${line} of the contract`}
                </li>
              ))}
            </ol>
          )}
          <ul class="shape-tree">
            {path.tree.map((node) => (
              <Node key={node.key} node={node} />
            ))}
          </ul>
        </section>
      ))}
      {unserved.map((each) => (
        <p key={each.line} class="meta">
          No path serves line {each.line} of the contract: {each.text}
        </p>
      ))}
      {!checked && unreached.length > 0 && (
        <p class="meta">No path reaches {listed(unreached.map(bare))}.</p>
      )}
      {empty.length > 0 && (
        <p class="meta">
          {listed(empty.map((entry) => entry.name))} {empty.length === 1 ? "reaches" : "reach"}{" "}
          nothing in this shape.
        </p>
      )}
    </div>
  );
}
