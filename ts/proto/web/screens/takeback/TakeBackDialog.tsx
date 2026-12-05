import { useEffect, useRef, useState } from "preact/hooks";
import { previewTakeBack, type TakeBackTarget, takeBack } from "../../api/takeback.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface Props {
  readonly project: string;
  readonly what: TakeBackTarget;
  // Whether it starts anew once it is taken back.
  readonly again: boolean;
  readonly onClose: () => void;
  // Told once it is taken back.
  readonly onDone: () => void;
}

// A dialogue over the page that says what taking a thing back takes with it, lets the person keep
// it as an earlier run or discard it, and takes it back once she confirms.
export function TakeBackDialog({ project, what, again, onClose, onDone }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [keep, setKeep] = useState(true);
  const preview = useLoad(
    () => previewTakeBack(project, what),
    [project, JSON.stringify(what)],
    "What goes with it could not be read",
  );
  const action = useAction("Nothing was taken back");
  useEffect(() => dialog.current?.showModal(), []);
  const found = preview.data;
  const confirm = () =>
    void action.run(async () => {
      if (!found) return;
      try {
        await takeBack(project, what, keep, again, found.token);
      } catch (error) {
        preview.reload();
        throw error;
      }
      onDone();
      onClose();
    });
  return (
    <dialog
      class="takeback-dialog"
      ref={dialog}
      aria-label={again ? "Run again" : "Take back"}
      onClose={onClose}
    >
      <div class="takeback-body">
        <h2>{again ? "Run again" : "Take back"}</h2>
        <Failure of={preview} />
        {found === null && preview.error === null && <p class="meta">Reading what goes with it…</p>}
        {found && (
          <>
            <p>
              <strong>{found.what}</strong>
            </p>
            {again && <p class="meta">It starts anew once it is taken back.</p>}
            {found.also.length > 0 && (
              <div class="takeback-also">
                <p class="meta">This also takes back:</p>
                <ul>
                  {found.also.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}
            {found.branches.length > 0 && (
              <p class="meta">
                The commits of {count(found.branches.length, "branch", "branches")} are set back:{" "}
                {found.branches.join(", ")}.
              </p>
            )}
            {found.refused !== null ? (
              <p class="error" role="alert">
                {found.refused}
              </p>
            ) : (
              <fieldset class="takeback-keep">
                <legend class="label">What was taken back</legend>
                <label>
                  <input type="radio" checked={keep} onChange={() => setKeep(true)} /> Keep it as an
                  earlier run, which you can bring back
                </label>
                <label>
                  <input type="radio" checked={!keep} onChange={() => setKeep(false)} /> Discard it
                  for good
                </label>
              </fieldset>
            )}
          </>
        )}
        <Failure of={action} />
        <div class="takeback-acts">
          {found && found.refused === null && (
            <Button variant="primary" disabled={action.pending} onClick={confirm}>
              {again ? "Take back and run again" : "Take back"}
            </Button>
          )}
          <Button onClick={onClose}>Not now</Button>
        </div>
      </div>
    </dialog>
  );
}
