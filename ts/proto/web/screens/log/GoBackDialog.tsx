import { useEffect, useRef, useState } from "preact/hooks";
import { rewindChat } from "../../api/chat.ts";
import { rewindPlanning, takeBack } from "../../api/takeback.ts";
import { type Branch, type GoBack, readGoBackTree } from "../../api/timeline.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Tree, type TreeNode } from "../../parts/tree/Tree.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface Props {
  readonly project: string;
  readonly what: GoBack;
  readonly onClose: () => void;
  // Told once it went back.
  readonly onDone: () => void;
}

// The branches as nested nodes, each under the one it goes with.
function nodesOf(tree: readonly Branch[], parent: string | null = null): TreeNode[] {
  return tree
    .filter((branch) => branch.parent === parent)
    .map((branch) => ({
      id: branch.key,
      label: branch.text,
      title: branch.text,
      children: nodesOf(tree, branch.key),
    }));
}

// Goes back as the author confirmed: a thing of a plan through its taking back, a chat through
// its own going back.
function goBack(project: string, what: GoBack, keep: boolean): Promise<unknown> {
  if (what.kind === "chat") return rewindChat(project, what.to);
  if (what.kind === "rewind") return rewindPlanning(project, what.thread, what.from);
  return takeBack(project, what, keep, false);
}

// A dialogue that first draws the tree of what goes with the thing, then takes it back, kept as
// an earlier run or discarded where it can be kept.
export function GoBackDialog({ project, what, onClose, onDone }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [keep, setKeep] = useState(true);
  const loaded = useLoad(
    () => readGoBackTree(project, what),
    [project, JSON.stringify(what)],
    "What goes with it could not be read",
  );
  const action = useAction("Nothing was taken back");
  useEffect(() => dialog.current?.showModal(), []);
  const found = loaded.data;
  const confirm = () =>
    void action.run(async () => {
      await goBack(project, what, keep && (found?.keeps ?? false));
      onDone();
      onClose();
    });
  return (
    <dialog
      class="takeback-dialog goback-dialog"
      ref={dialog}
      aria-label="Take back"
      onClose={onClose}
    >
      <div class="takeback-body">
        <h2>Take back</h2>
        <Failure of={loaded} />
        {found === null && loaded.error === null && <p class="meta">Reading what goes with it…</p>}
        {found && (
          <>
            <p class="meta">
              {found.tree.length > 1 ? "This goes, with everything under it:" : "This goes:"}
            </p>
            <div class="goback-tree">
              <Tree nodes={nodesOf(found.tree)} label="What is taken back" />
            </div>
            {found.refused !== null ? (
              <p class="error" role="alert">
                {found.refused}
              </p>
            ) : found.keeps ? (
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
            ) : (
              <p class="meta">A chat that goes back is not kept as an earlier run.</p>
            )}
          </>
        )}
        <Failure of={action} />
        <div class="takeback-acts">
          {found && found.refused === null && (
            <Button variant="primary" disabled={action.pending} onClick={confirm}>
              Take back
            </Button>
          )}
          <Button onClick={onClose}>Not now</Button>
        </div>
      </div>
    </dialog>
  );
}
