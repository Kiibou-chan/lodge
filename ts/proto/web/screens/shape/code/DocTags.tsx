import { useEffect, useState } from "preact/hooks";
import type { DocTag } from "../../../../shared/shapeDoc.ts";

// Whether the page holds an element of this ID, which the tag then links to.
function useAnchor(id: string | null): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => setHeld(id !== null && document.getElementById(id) !== null), [id]);
  return held;
}

const anchorOf = (tag: DocTag): string | null =>
  tag.kind === "step" ? `row-${tag.step}` : tag.kind === "line" ? `line-${tag.line}` : null;

function Tag({ tag }: { readonly tag: DocTag }) {
  const id = anchorOf(tag);
  const held = useAnchor(id);
  if (held)
    return (
      <a class="tag code-tag" data-kind={tag.kind} href={`#${id}`}>
        {tag.text}
      </a>
    );
  return (
    <span class="tag code-tag" data-kind={tag.kind}>
      {tag.text}
    </span>
  );
}

// The step and the lines of the contract that a name serves, and where it is stored, as small
// tags; each of the step and the lines is a link where the page has it.
export function DocTags({ tags }: { readonly tags: readonly DocTag[] }) {
  if (tags.length === 0) return null;
  return (
    <p class="code-tags">
      {tags.map((tag) => (
        <Tag key={`${tag.kind}-${tag.text}`} tag={tag} />
      ))}
    </p>
  );
}
