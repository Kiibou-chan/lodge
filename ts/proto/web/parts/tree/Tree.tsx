import type { ComponentChildren } from "preact";

// One thing of a tree, with what hangs off it.
export interface TreeNode {
  readonly id: string;
  readonly label: ComponentChildren;
  // The label in full, where the row cuts it.
  readonly title?: string;
  // A few words after the label, such as why it hangs off the thing above.
  readonly meta?: string;
  readonly children: readonly TreeNode[];
}

const ROW = 30;
const INDENT = 20;

interface Placed {
  readonly node: TreeNode;
  readonly depth: number;
  readonly parent: number | null;
}
function flatten(nodes: readonly TreeNode[], depth = 0, parent: number | null = null) {
  const rows: Placed[] = [];
  const walk = (list: readonly TreeNode[], level: number, above: number | null) => {
    for (const node of list) {
      const index = rows.length;
      rows.push({ node, depth: level, parent: above });
      walk(node.children, level + 1, index);
    }
  };
  walk(nodes, depth, parent);
  return rows;
}

// A tree drawn as rows, each child hanging off its parent by a curved line.
export function Tree({
  nodes,
  label,
}: {
  readonly nodes: readonly TreeNode[];
  readonly label: string;
}) {
  const rows = flatten(nodes);
  const deepest = Math.max(0, ...rows.map((row) => row.depth));
  return (
    <div class="tree" style={`height: ${rows.length * ROW}px`}>
      <svg
        class="tree-lines"
        width={(deepest + 1) * INDENT}
        height={rows.length * ROW}
        aria-hidden="true"
      >
        {rows.map((row, index) => {
          const y = index * ROW + ROW / 2;
          const x = row.depth * INDENT + 5;
          if (row.parent === null) return <circle key={row.node.id} cx={x} cy={y} r={3.5} />;
          const above = rows[row.parent];
          const px = (above?.depth ?? 0) * INDENT + 5;
          const py = row.parent * ROW + ROW / 2 + 4;
          return (
            <g key={row.node.id}>
              <path
                d={`M ${px} ${py} L ${px} ${y - 8} Q ${px} ${y} ${px + 8} ${y} L ${x - 4} ${y}`}
              />
              <circle cx={x} cy={y} r={3.5} />
            </g>
          );
        })}
      </svg>
      <ol class="tree-rows" aria-label={label}>
        {rows.map((row) => (
          <li
            key={row.node.id}
            style={`padding-left: ${row.depth * INDENT + 16}px; height: ${ROW}px`}
          >
            <span class="tree-label" title={row.node.title}>
              {row.node.label}
            </span>
            {row.node.meta && <span class="tree-meta">{row.node.meta}</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
