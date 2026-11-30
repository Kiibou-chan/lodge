import { Link } from "wouter-preact";
import type { WaitingItem } from "../../api/types.ts";
import { Age } from "../../parts/Age.tsx";
import { count } from "../../parts/count.ts";
import { ProjectTag } from "../../parts/mark/ProjectTag.tsx";
import { Linked } from "../../parts/Ref.tsx";
import { sentence } from "../../parts/sentence.ts";
import { heldDetails, heldKey } from "../../state/waiting.ts";
import { headline, itemKey, KINDS, kindLabel } from "./kinds.ts";

const DAY = 86_400_000;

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
  const kind = KINDS[item.kind];
  const old = Date.now() - Date.parse(item.at) > DAY;
  return (
    <li>
      <Link
        href={`/waiting/${encodeURIComponent(itemKey(item))}`}
        class={`row waiting-row${active ? " active" : ""}`}
        data-tone={kind.tone}
        aria-current={active ? "true" : undefined}
      >
        <span class="row-head">
          <kind.icon size={14} aria-hidden="true" />
          <span class="row-line">
            <Linked project={item.project} text={line} plain />
          </span>
          <span class={old ? "old" : undefined}>
            <Age at={item.at} />
          </span>
        </span>
        <span class="row-meta">
          {kindLabel(item)}
          {about !== null && about !== line && ` · ${about}`}
          {item.task?.step && ` · ${sentence(item.task.step)}`}
          {item.options.length > 0 && ` · ${count(item.options.length, "option")}`}
          <ProjectTag project={item.project} />
        </span>
      </Link>
    </li>
  );
}
