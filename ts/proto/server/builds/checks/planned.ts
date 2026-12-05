// Planned against built, without a model: at the end of the step every name the shape of the code
// planned for it is written, and each name the builder added of its own is named.
import { againstPlan, plannedKey } from "../../../shared/buildPlanned.ts";
import type { Context } from "./context.ts";
import type { Checked } from "./plain.ts";

export function asPlanned(context: Context): Checked {
  const planned = context.shape.flatMap((file) =>
    file.things.map((name) => ({ path: file.path, name })),
  );
  const against = againstPlan(planned, context.entries);
  const untouched = planned.filter((name) => against.marks.get(plannedKey(name)) === "untouched");
  return {
    check: "as-planned",
    read: `${planned.length} names planned for the step against what the build wrote`,
    found: [
      ...untouched.map((name) => ({
        text: `“${name.name}” in “${name.path}” was planned for this step and not written. Write it, or say in your report why you did not.`,
      })),
      ...against.unplanned.map((name) => ({
        text: `“${name.name}” was written and not planned; you added it as your own.`,
      })),
    ],
  };
}
