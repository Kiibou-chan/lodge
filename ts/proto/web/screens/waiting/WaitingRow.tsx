import { Link } from "wouter-preact";
import type { WaitingItem } from "../../api/types.ts";
import { Age } from "../../parts/Age.tsx";
import { ProjectTag } from "../../parts/mark/ProjectTag.tsx";
import { heldDetails, heldKey } from "../../state/waiting.ts";
import { KindMark } from "./KindMark.tsx";
import { headline, itemKey, KINDS } from "./kinds.ts";

interface Props {
  readonly item: WaitingItem;
  readonly active: boolean;
}
export function WaitingRow({ item, active }: Props) {
  const held =
    item.kind === "held draft"
      ? heldDetails.value.get(heldKey(item.project, item.held))
      : undefined;
  const line = headline(item, held);
  const about = item.task?.title ?? item.about?.title ?? null;
  return (
    <li>
      <Link
        href={`/waiting/${encodeURIComponent(itemKey(item))}`}
        class={`row${active ? " active" : ""}`}
        data-tone={KINDS[item.kind].tone}
        aria-current={active ? "true" : undefined}
      >
        <span class="row-top">
          <KindMark item={item} />
          <ProjectTag project={item.project} />
          <Age at={item.at} />
        </span>
        <span class="row-line">{line}</span>
        {about !== null && about !== line && (
          <span class="row-meta">
            {about}
            {item.task?.step && ` · ${item.task.step}`}
            {item.options.length > 0 && ` · ${item.options.length} options`}
          </span>
        )}
      </Link>
    </li>
  );
}
