import type { CodeStyle } from "../../../../shared/shapeCode.ts";
import { type Anchors, namesNothing, type StepInfo } from "../../../../shared/shapeDoc.ts";
import { bareName, thingKey } from "../../../../shared/shapeRefs.ts";
import { CheckMark } from "../CheckMark.tsx";
import { inStep, useShape } from "../context.ts";
import { fileAnchor } from "./anchors.ts";
import { CodeName } from "./CodeName.tsx";
import { NothingKey } from "./NothingKey.tsx";
import { thingOf } from "./thing.ts";

const STATE_WORDS = { new: "New", changed: "Changed" } as const;

interface Props {
  readonly path: string;
  readonly style: CodeStyle;
  readonly steps: ReadonlyMap<string, StepInfo>;
  readonly anchors: Anchors;
  readonly go: (key: string) => void;
}

// One file as code: its names in the order the plan lists them, as documentation with their
// declarations.
export function CodeFile({ path, style, steps, anchors, go }: Props) {
  const { plan, graph, step, changes, checked } = useShape();
  const file = plan.shape.files.find((each) => each.path === path);
  if (!file) return null;
  const names = file.things.flatMap((thing) => graph.names.get(thingKey(path, thing.name)) ?? []);
  const shown = names.filter((name) => inStep(step, name.step));
  const removed = (changes?.removed ?? []).filter((each) => each.path === path);
  const nothing = shown.some((name) => namesNothing(thingOf(graph, name), style, graph.resolve));
  return (
    <section class="code-file" id={fileAnchor(plan.of, path)} aria-label={path}>
      <header>
        <code>{path}</code>
        <span class="tag" data-state={file.state}>
          {STATE_WORDS[file.state]}
        </span>
        <CheckMark texts={checked?.get(path)} />
      </header>
      <NothingKey shown={nothing} />
      {shown.length === 0 && removed.length === 0 && (
        <p class="meta">This file has no names for the chosen step.</p>
      )}
      {shown.map((name) => (
        <CodeName
          key={name.key}
          name={name}
          style={style}
          step={name.step ? (steps.get(name.step) ?? null) : null}
          anchors={anchors}
          go={go}
        />
      ))}
      {removed.map((each) => (
        <pre key={each.name} class="code-block code-removed">
          <span class="code-line" data-comment>
            {`// ${bareName(each.name)}: taken out since the approval\n`}
          </span>
        </pre>
      ))}
    </section>
  );
}
