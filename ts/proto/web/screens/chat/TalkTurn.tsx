import { useState } from "preact/hooks";
import { Markdown } from "../../parts/Markdown.tsx";
import { withPartNames } from "../../parts/Refs.tsx";
import { stamp } from "../../parts/stamp.ts";
import type { TalkLine } from "./talkLines.ts";

// A text longer than this is shown by its start, and opens.
const LONG = 320;

interface Props {
  readonly project: string;
  readonly line: Extract<TalkLine, { what: "say" | "answer" }>;
  readonly label: string;
  readonly parts: ReadonlyMap<string, string>;
}
// What one side of a talk said in a turn. A longer text shows its first lines, fading out: a
// click on them opens it, and the button at the end of the label opens and closes it.
export function TalkTurn({ project, line, label, parts }: Props) {
  const [open, setOpen] = useState(false);
  const long = line.text.length > LONG;
  const cut = long && !open;
  return (
    <div class="talk-line" data-what={line.what} title={stamp(line.at)}>
      <p class="label">
        {label}
        {long && (
          <button
            type="button"
            class="talk-more"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? "Show less" : "Show all"}
          </button>
        )}
      </p>
      {/* The button in the label is the control for the keyboard; a click on the faded text is a
          shortcut for the pointer. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the label's button opens it as well */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the label's button opens it as well */}
      <div
        class="talk-line-text"
        data-cut={cut ? "" : undefined}
        onClick={(event) => {
          if (cut && !(event.target as Element).closest("a")) setOpen(true);
        }}
      >
        <Markdown text={withPartNames(line.text, parts)} project={project} />
      </div>
    </div>
  );
}
