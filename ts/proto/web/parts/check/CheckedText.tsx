import type { ComponentChildren } from "preact";
import { readCheck, reviseText } from "../../api/writing.ts";
import { Memory } from "../Memory.tsx";
import { useLoad } from "../useLoad.ts";
import { CheckLine } from "./CheckLine.tsx";

interface Props {
  readonly project: string;
  // What the check is filed under: a record's ID, or a thread's message.
  readonly target: string;
  readonly text: string;
  // Draws the text: the person's revision when there is one, the agent's otherwise.
  readonly children: (text: string) => ComponentChildren;
}
// A text an agent wrote, with the line saying how its check against the writing rules went.
export function CheckedText({ project, target, text, children }: Props) {
  const loaded = useLoad(() => readCheck(project, target), [project, target]);
  const check = loaded.data;
  const revision = check && check.state !== "clean" ? check.revision : null;
  return (
    <>
      {children(revision ?? text)}
      {check && (
        <Memory at={`check/${target}`}>
          <CheckLine
            check={check}
            text={text}
            onRevise={async (revised) => {
              await reviseText(project, target, revised);
              loaded.reload();
            }}
          />
        </Memory>
      )}
    </>
  );
}
