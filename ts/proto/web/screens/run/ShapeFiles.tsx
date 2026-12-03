import type { Plan } from "../../../shared/plans.ts";

// The files of a plan's shape of the code, each with the modules, classes, and functions in it
// and the step that writes each, named by its number and name.
export function ShapeFiles({ plan }: { readonly plan: Plan }) {
  const steps = new Map(plan.steps.map((step, at) => [step.id, `${at + 1}, ${step.name}`]));
  return (
    <ul class="shape-files">
      {plan.shape.files.map((file) => (
        <li key={file.path}>
          <p>
            <code>{file.path}</code>{" "}
            <span class="tag">{file.state === "new" ? "New" : "Changed"}</span>
          </p>
          <ul>
            {file.things.map((thing) => (
              <li key={thing.name}>
                <code>{thing.name}</code> <span>{thing.text}</span>
                {thing.step && steps.has(thing.step) && (
                  <span class="meta"> · written by step {steps.get(thing.step)}</span>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
