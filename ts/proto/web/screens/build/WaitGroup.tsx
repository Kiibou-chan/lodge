import type { CheckName, Waiting } from "../../../shared/build.ts";
import { keepItems, sendItems } from "../../api/buildPage.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";
import { WaitingItem } from "./WaitingItem.tsx";
import { CHECK_WORDS } from "./words.ts";

interface Props {
  readonly project: string;
  readonly run: string;
  readonly check: CheckName;
  readonly items: readonly Extract<Waiting, { kind: "finding" }>[];
  readonly onChanged: () => void;
  readonly onSent: () => void;
}

// The findings of one check that wait for the author: one answer for all of them, and each
// finding with its own answer in a fold.
export function WaitGroup({ project, run, check, items, onChanged, onSent }: Props) {
  const action = useAction("Your answer was not sent");
  const ids = items.map((item) => item.id);
  const done = (sent: Promise<unknown>) => sent.then(onChanged);
  return (
    <li class="build-group">
      <Memory at={`waiting-group/${check}`}>
        <p class="label">{CHECK_WORDS[check]}</p>
        <p>{items.length} findings</p>
        <div class="step-acts">
          <Button
            variant="primary"
            disabled={action.pending}
            onClick={() => void action.run(() => done(keepItems(project, run, ids)))}
          >
            Keep all {items.length}
          </Button>
          <Fold name="send" class="send-back">
            <summary>Send all {items.length} back with one note</summary>
            <TextForm
              label="What the builder should change"
              submit="Send back"
              action={action}
              onSubmit={(text) => done(sendItems(project, run, ids, text)).then(onSent)}
            />
          </Fold>
        </div>
        <Failure of={action} />
        <Fold name="each" class="build-each">
          <summary>Answer each finding on its own</summary>
          <ul>
            {items.map((item) => (
              <WaitingItem
                key={item.id}
                project={project}
                run={run}
                item={item}
                clash={undefined}
                onChanged={onChanged}
                onSent={onSent}
              />
            ))}
          </ul>
        </Fold>
      </Memory>
    </li>
  );
}
