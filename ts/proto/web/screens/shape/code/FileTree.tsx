import { FileCode, Folder } from "lucide-preact";
import type { TreeNode } from "./tree.ts";

const STATE_WORDS = { new: "New", changed: "Changed" } as const;

interface Props {
  readonly nodes: readonly TreeNode[];
  // The file shown, and the way to open one.
  readonly active: string | null;
  readonly onOpen: (path: string) => void;
}
// The files of the shape as folders that fold, each file marked as new or changed.
export function FileTree({ nodes, active, onOpen }: Props) {
  return (
    <ul class="code-tree">
      {nodes.map((node) =>
        node.kind === "folder" ? (
          <li key={node.path}>
            <details open>
              <summary>
                <Folder size={13} aria-hidden="true" />
                <span>{node.name}</span>
              </summary>
              <FileTree nodes={node.children} active={active} onOpen={onOpen} />
            </details>
          </li>
        ) : (
          <li key={node.path}>
            <button
              type="button"
              class="code-tree-file"
              aria-current={node.path === active ? "true" : undefined}
              title={node.path}
              onClick={() => onOpen(node.path)}
            >
              <FileCode size={13} aria-hidden="true" />
              <span>{node.name}</span>
              <span class="tag" data-state={node.state}>
                {STATE_WORDS[node.state]}
              </span>
            </button>
          </li>
        ),
      )}
    </ul>
  );
}
