import type { DocTag } from "../../../../shared/shapeDoc.ts";

function Mark({ text, href }: { readonly text: string; readonly href: string | null }) {
  return href === null ? <>{text}</> : <a href={href}>{text}</a>;
}

function Tag({ tag }: { readonly tag: DocTag }) {
  if (tag.kind === "lines")
    return (
      <span class="tag code-tag" data-kind="lines">
        {tag.label}{" "}
        {tag.lines.map((each, at) => (
          <span key={each.line}>
            {at > 0 && ", "}
            <Mark text={String(each.line)} href={each.href} />
          </span>
        ))}
      </span>
    );
  return (
    <span class="tag code-tag" data-kind={tag.kind}>
      <Mark text={tag.text} href={tag.kind === "step" ? tag.href : null} />
    </span>
  );
}

// The step and the lines of the contract that a name serves, and where it is stored, as small
// tags; the step and each line is a link where the tag says the page holds it.
export function DocTags({ tags }: { readonly tags: readonly DocTag[] }) {
  if (tags.length === 0) return null;
  return (
    <p class="code-tags">
      {tags.map((tag) => (
        <Tag key={tag.kind} tag={tag} />
      ))}
    </p>
  );
}
