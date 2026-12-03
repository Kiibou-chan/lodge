import { NEEDS_OF, type NeedOf } from "../../../shared/planCalls.ts";
import { setNeedKind } from "../../api/chat.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";

const KIND_WORDS: Readonly<Record<NeedOf, string>> = {
  contract: "Its contract",
  shape: "Its shape of the code",
  built: "It built, before building",
  "built-first": "It built, before planning",
};

interface Props {
  readonly project: string;
  // The plan whose chat the change goes to, what needs, and what is needed.
  readonly thread: string;
  readonly of: string;
  readonly on: string;
  readonly kind: NeedOf;
  readonly name: string;
  readonly onChanged: () => void;
}
// What a part or a row needs of another, as a choice she can change.
export function NeedKind({ project, thread, of, on, kind, name, onChanged }: Props) {
  const action = useAction("The need was not changed");
  return (
    <>
      <select
        class="need-kind"
        aria-label={`What is needed of “${name}”`}
        value={kind}
        disabled={action.pending}
        onChange={(event) => {
          const next = event.currentTarget.value as NeedOf;
          void action.run(async () => {
            await setNeedKind(project, thread, of, on, next);
            onChanged();
          });
        }}
      >
        {NEEDS_OF.map((each) => (
          <option key={each} value={each}>
            {KIND_WORDS[each]}
          </option>
        ))}
      </select>
      <Failure of={action} />
    </>
  );
}
