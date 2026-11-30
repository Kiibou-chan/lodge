import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { type Brief, readBrief } from "../../../api/waiting.ts";
import { Button } from "../../../parts/Button.tsx";
import type { Action } from "../../../parts/useAction.ts";

interface Props {
  readonly project: string;
  readonly task: string;
  readonly label: string;
  readonly action: Action;
  // What may follow once the brief is read.
  readonly then?: (brief: Brief) => ComponentChildren;
}
// The brief a session on the task would get; a launch names the brief that was read.
export function BriefReader({ project, task, label, action, then }: Props) {
  const [brief, setBrief] = useState<Brief | null>(null);
  if (brief === null)
    return (
      <Button
        disabled={action.pending}
        onClick={() => void action.run(async () => setBrief(await readBrief(project, task)))}
      >
        {label}
      </Button>
    );
  return (
    <>
      <pre class="brief">{brief.brief}</pre>
      {then?.(brief)}
    </>
  );
}
