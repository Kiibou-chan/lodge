import { Markdown } from "../../parts/Markdown.tsx";
import { withPartNames } from "../../parts/Refs.tsx";
import { stamp } from "../../parts/stamp.ts";
import type { TalkLine } from "./talkLines.ts";

interface Props {
  readonly project: string;
  readonly line: Extract<TalkLine, { what: "say" | "answer" }>;
  // The speaker's name, with the model and effort where the turn has ended.
  readonly label: string;
  readonly parts: ReadonlyMap<string, string>;
}
// What one side of a talk said in a turn, in full at the chat's indent: the speaker's name with a
// colour mark at the left, then the text.
export function TalkTurn({ project, line, label, parts }: Props) {
  return (
    <div class="talk-line" data-what={line.what} title={stamp(line.at)}>
      <p class="label">{label}</p>
      <div class="talk-line-text">
        <Markdown text={withPartNames(line.text, parts)} project={project} />
      </div>
    </div>
  );
}
