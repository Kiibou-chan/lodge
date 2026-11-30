import { Fold } from "../Fold.tsx";
import { Linked } from "../Ref.tsx";
import { type BriefLine, parseBrief } from "./parse.ts";

const EMPTY = new Set(["none", "missing"]);

function Line({ project, line }: { readonly project: string; readonly line: BriefLine }) {
  return (
    <div class="brief-line" style={{ "--depth": line.depth }}>
      {line.label !== null && <span class="label">{line.label}</span>}
      <span class={EMPTY.has(line.text) ? "meta" : undefined}>
        <Linked project={project} text={line.text} />
      </span>
    </div>
  );
}

interface Props {
  readonly project: string;
  readonly text: string;
}
// A session's brief set as a page: its sections under headings, each line with what lodge wrote
// as a label, and IDs as links. The text as the session reads it is one fold away.
export function BriefView({ project, text }: Props) {
  const brief = parseBrief(text);
  return (
    <div class="brief-view">
      {brief.title && (
        <h3>
          <Linked project={project} text={brief.title} />
        </h3>
      )}
      {brief.intro.map((line) => (
        <p key={line} class={brief.sections.length > 0 ? "meta" : undefined}>
          <Linked project={project} text={line} />
        </p>
      ))}
      {brief.sections.map((section) => {
        const only = section.lines.length === 1 ? section.lines[0] : undefined;
        const nothing = only !== undefined && only.label === null && EMPTY.has(only.text);
        return (
          <section key={section.title}>
            <h4>
              {section.title}
              {nothing && <span class="meta"> · {only.text}</span>}
            </h4>
            {!nothing &&
              section.lines.map((line, at) => (
                <Line key={`${at}${line.text}`} project={project} line={line} />
              ))}
          </section>
        );
      })}
      {brief.sections.length > 0 && (
        <Fold name="brief-text" class="level">
          <summary>As the session reads it</summary>
          <pre class="brief">{text}</pre>
        </Fold>
      )}
    </div>
  );
}
