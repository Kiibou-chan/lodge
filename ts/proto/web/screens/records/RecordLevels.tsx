import { confirmRecord, type Shown } from "../../api/records.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { RecordLink } from "../../parts/RecordLink.tsx";
import { Linked } from "../../parts/Ref.tsx";
import { sentence } from "../../parts/sentence.ts";
import { TextForm } from "../../parts/TextForm.tsx";
import { Threads } from "../../parts/Threads.tsx";
import { useAction } from "../../parts/useAction.ts";
import { answered } from "../../state/waiting.ts";
import { openFlags } from "./flags.ts";
import { Provenance } from "./Provenance.tsx";

interface Props {
  readonly project: string;
  readonly shown: Shown;
  // Called after a write to the record.
  readonly onChanged: () => void;
}
// What a record has under its statement: what it still asks, the confirmation, why (one step
// away), where it comes from, and its threads.
export function RecordLevels({ project, shown, onChanged: changed }: Props) {
  const confirming = useAction("The record was not confirmed");
  const { level1: record, level2, level3, changing, threads, confirmable } = shown;
  const id = record.id;
  const open = openFlags(record);
  const settled = record.flags.filter((flag) => !open.includes(flag));
  return (
    <>
      {open.length > 0 && (
        <ul class="flags">
          {open.map((flag) => (
            <li key={flag}>
              <Linked project={project} text={sentence(flag)} />
            </li>
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        <p class="meta">
          <Linked project={project} text={sentence(settled.join(" · "))} />
        </p>
      )}
      {confirmable && (
        <Fold name="confirm" class="level" open={open.some((flag) => flag.startsWith("awaiting"))}>
          <summary>Confirm as yours</summary>
          <TextForm
            label="Your words"
            submit="Confirm"
            primary
            action={confirming}
            onSubmit={async (words) => {
              await answered(confirmRecord(project, id, words));
              changed();
            }}
          />
          <Failure of={confirming} />
        </Fold>
      )}
      {record.kind === "decision" && level2 && (
        <Fold name="reasoning" class="level">
          <summary>Reasoning</summary>
          <p class="reasoning">
            <Linked project={project} text={level2} />
          </p>
        </Fold>
      )}
      {record.kind === "spec" && changing.length > 0 && (
        <Fold name="behind" class="level">
          <summary>Decisions behind it</summary>
          <ul class="behind">
            {changing.map((decision) => (
              <li key={decision.id}>
                <RecordLink project={project} id={decision.id}>
                  {decision.title}
                </RecordLink>
                <span class="meta">
                  {" "}
                  {sentence(decision.status)} · {decision.decidedBy}
                </span>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      <Provenance project={project} level3={level3} />
      <Threads project={project} about={id} threads={threads} onWritten={changed} />
    </>
  );
}
