import { X } from "lucide-preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import { codeStyle } from "../../../../shared/shapeCode.ts";
import { inStep, useShape } from "../context.ts";
import { pathOfAnchor } from "./anchors.ts";
import { CodeFile } from "./CodeFile.tsx";
import { FileTree } from "./FileTree.tsx";
import { Starts } from "./Starts.tsx";
import { StepSelect } from "./StepSelect.tsx";
import { closeTab, openTab, type Tabs } from "./tabs.ts";
import { fileTree } from "./tree.ts";
import { useCodeStyle } from "./useCodeStyle.ts";

// The shape as code, in an editor's layout: the files as a tree at the left, the files opened as
// tabs, and the shown file's names as documentation: a description, tags, and a declaration in the
// project's language.
export function CodeView() {
  const { project, plan, graph, step, setStep, setPick, pick, rowId, changes } = useShape();
  const style = useCodeStyle(project);
  const [plain, setPlain] = useState(false);
  const shown = plain ? codeStyle("plain", null, null) : style;
  const [open, setOpen] = useState<Tabs>(() =>
    openTab({ tabs: [], active: null }, firstFile(plan)),
  );
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  const files = plan.shape.files;
  const inView = files.filter((file) =>
    file.things.some((thing) =>
      inStep(step, graph.names.get(`${file.path}:${thing.name}`)?.step ?? null),
    ),
  );
  const steps = useMemo(
    () =>
      new Map(
        plan.steps.map((each, at) => [
          each.id,
          {
            id: each.id,
            number: at + 1,
            sub: each.sub,
            lines: each.lines.map((line) => line.line),
          },
        ]),
      ),
    [plan.steps],
  );
  const anchors = useMemo(
    () => ({
      steps: new Set(steps.keys()),
      lines: new Set(plan.contract.lines.map((_, at) => at + 1)),
    }),
    [steps, plan.contract],
  );
  const reveal = (path: string, id: string | null) => {
    setOpen((was) => openTab(was, path));
    setScrollTo(id);
  };
  const go = (key: string) => {
    const name = graph.names.get(key);
    if (name?.side !== "own" || name.path === null) return;
    if (!inStep(step, name.step)) setStep("all");
    setPick({ kind: "name", key });
    reveal(name.path, rowId(key));
  };
  // A name picked on the map, or a link from the plan check to a file, opens where it stands.
  useEffect(() => {
    if (pick?.kind !== "name") return;
    const path = graph.names.get(pick.key)?.path;
    if (path && graph.names.get(pick.key)?.side === "own") reveal(path, rowId(pick.key));
  }, [pick]);
  useEffect(() => {
    const apply = () => {
      const path = pathOfAnchor(plan.of, window.location.hash);
      if (path && files.some((file) => file.path === path))
        reveal(path, `shape-${plan.of}-file-${path}`);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, [plan.of]);
  useEffect(() => {
    if (scrollTo === null) return;
    document.getElementById(scrollTo)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    setScrollTo(null);
  }, [scrollTo, open.active]);
  const active =
    open.active !== null && files.some((file) => file.path === open.active) ? open.active : null;
  return (
    <div class="code-view">
      <div class="code-head">
        <Starts go={go} />
        <div class="code-options">
          <label class="code-switch">
            <input
              type="checkbox"
              checked={plain}
              onChange={(event) => setPlain(event.currentTarget.checked)}
            />
            <span>Plain words</span>
          </label>
          <span class="code-legend">
            <span class="code-key" data-mark="new" aria-hidden="true" />
            {changes ? "New since the approval" : "New"}
            <span class="code-key" data-mark="changed" aria-hidden="true" />
            {changes ? "Changed since the approval" : "Changed"}
          </span>
        </div>
      </div>
      <div class="code-editor">
        <nav class="code-side" aria-label="Files">
          <StepSelect />
          <FileTree
            nodes={fileTree(inView.map((file) => ({ path: file.path, state: file.state })))}
            active={active}
            onOpen={(path) => reveal(path, null)}
          />
          {inView.length === 0 && <p class="meta">No file has names for the chosen step.</p>}
        </nav>
        <div class="code-main">
          <div class="code-tabs" role="tablist" aria-label="Opened files">
            {open.tabs.map((path) => (
              <span key={path} class="code-tab" data-active={path === active || undefined}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={path === active}
                  title={path}
                  onClick={() => reveal(path, null)}
                >
                  {path.split("/").at(-1)}
                </button>
                <button
                  type="button"
                  class="icon-btn"
                  aria-label={`Close ${path}`}
                  title={`Close ${path}`}
                  onClick={() => setOpen((was) => closeTab(was, path))}
                >
                  <X size={12} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
          {active ? (
            <CodeFile path={active} style={shown} steps={steps} anchors={anchors} go={go} />
          ) : (
            <p class="meta">Open a file from the list to read its names.</p>
          )}
        </div>
      </div>
    </div>
  );
}

const firstFile = (plan: {
  readonly shape: { readonly files: readonly { readonly path: string }[] };
}) => plan.shape.files[0]?.path ?? "";
