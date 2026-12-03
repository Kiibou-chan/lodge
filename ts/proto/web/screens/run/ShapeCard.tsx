import { Shapes } from "lucide-preact";
import { planOn } from "../../../shared/plans.ts";
import type { ChatView, Proposed } from "../chat/view.ts";
import { ShapeView } from "../shape/ShapeView.tsx";
import { useShownOnPage } from "../shape/shownOnPage.ts";
import { GateLine } from "./GateLine.tsx";

interface Props {
  readonly chat: ChatView;
  readonly item: Proposed;
  readonly onChanged: () => void;
}
// The shape of the code for a plan's steps where the session proposes it, and the person's go.
// Beside a page that shows the shape in full, the card points to it instead of showing it again.
export function ShapeCard({ chat, item, onChanged }: Props) {
  const plan = planOn(chat.planning.plans, item.value);
  const at = useShownOnPage(item.value);
  if (!plan) return null;
  return (
    <GateLine
      project={chat.project}
      item={item}
      icon={Shapes}
      lead="Modules, functions, and files the builders will write. No code exists yet."
      accept="Accept the shape of the code"
      hint="To change it, write in the chat what should change."
      held={null}
      onChanged={onChanged}
    >
      {at ? (
        <a
          class="shape-elsewhere"
          href={`#${at}`}
          onClick={(event) => {
            event.preventDefault();
            document.getElementById(at)?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          See the shape of the code on this page
        </a>
      ) : (
        <ShapeView plan={plan} chat={chat} />
      )}
    </GateLine>
  );
}
