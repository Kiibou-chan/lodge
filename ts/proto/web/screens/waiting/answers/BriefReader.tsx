import type { ComponentChildren } from "preact";
import { type Brief, readBrief } from "../../../api/waiting.ts";
import { Button } from "../../../parts/Button.tsx";
import { BriefView } from "../../../parts/brief/BriefView.tsx";
import { useRemembered } from "../../../parts/Memory.tsx";
import type { Action } from "../../../parts/useAction.ts";
import { useLoad } from "../../../parts/useLoad.ts";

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
  const [reading, setReading] = useRemembered("brief", false);
  const read = useLoad(
    () => (reading ? readBrief(project, task) : Promise.resolve(null)),
    [reading, project, task],
  );
  const brief = reading ? read.data : null;
  if (brief === null)
    return (
      <>
        <Button
          disabled={action.pending || (reading && !read.error)}
          onClick={() => (reading ? read.reload() : setReading(true))}
        >
          {label}
        </Button>
        {read.error && <p class="error">{read.error}</p>}
      </>
    );
  return (
    <>
      <BriefView project={project} text={brief.brief} />
      {then?.(brief)}
    </>
  );
}
