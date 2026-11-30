import type { ComponentChildren } from "preact";
import { type Brief, readBrief } from "../../api/waiting.ts";
import { Button } from "../Button.tsx";
import { Failure } from "../Failure.tsx";
import { useRemembered } from "../Memory.tsx";
import type { Action } from "../useAction.ts";
import { useLoad } from "../useLoad.ts";
import { BriefView } from "./BriefView.tsx";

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
    "The brief did not load",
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
        <Failure of={read} />
      </>
    );
  return (
    <>
      <BriefView project={project} text={brief.brief} />
      {then?.(brief)}
    </>
  );
}
