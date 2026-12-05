import { count } from "../../parts/count.ts";
import { useShape } from "./context.ts";

// How the shape changed since its go, where it changed after one; the list and the map mark each
// name.
export function ChangesLine() {
  const { changes } = useShape();
  if (!changes) return null;
  const parts = [
    changes.added.size > 0 && `${count(changes.added.size, "name")} new`,
    changes.changed.size > 0 && `${count(changes.changed.size, "name")} changed`,
    changes.removed.length > 0 && `${count(changes.removed.length, "name")} taken out`,
  ].filter((each): each is string => typeof each === "string");
  return (
    <p class="shape-since">
      <span class="tag" data-tone="start">
        Changed since it was approved
      </span>{" "}
      {parts.join(", ")}.
    </p>
  );
}
