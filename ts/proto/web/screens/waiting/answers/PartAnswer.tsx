import { Link } from "wouter-preact";
import type { PartWait } from "../../../../shared/partWaits.ts";
import {
  buildingPath,
  chatPath,
  planningPath,
  planPagePath,
  projectSettingsPath,
} from "../../../parts/taskPaths.ts";
import { buildPath } from "../../build/words.ts";

// Where the item is answered: the box of its build's page, the plan's page, or its chat.
function placeOf(item: PartWait): { readonly href: string; readonly text: string } {
  const { project, plan, build } = item;
  if (build) return { href: buildPath(project, build.step, build.run), text: "Open the build" };
  if (item.what === "card" && plan)
    return { href: buildingPath(project, plan), text: "Open the build" };
  if (item.what === "permission")
    return { href: projectSettingsPath(project), text: "Answer in the project's settings" };
  if (item.what === "questions" && plan)
    return { href: `${planPagePath(project, plan)}#plan-questions`, text: "Open the plan" };
  if (plan) return { href: planningPath(project, plan), text: "Answer in the planning chat" };
  return { href: chatPath(project), text: "Answer in the chat" };
}

// The link to the place whose box carries the item's controls.
export function PartAnswer({ item }: { readonly item: PartWait }) {
  const place = placeOf(item);
  return (
    <p>
      <Link class="btn btn-primary" href={place.href}>
        {place.text}
      </Link>
    </p>
  );
}
