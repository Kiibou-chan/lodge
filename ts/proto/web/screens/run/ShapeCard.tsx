import { Shapes } from "lucide-preact";
import { planOn } from "../../../shared/plans.ts";
import type { ChatView, Proposed } from "../chat/view.ts";
import { GateLine } from "./GateLine.tsx";
import { ShapeFiles } from "./ShapeFiles.tsx";

interface Props {
  readonly chat: ChatView;
  readonly item: Proposed;
  readonly onChanged: () => void;
}
// The shape of the code for a plan's steps where the session proposes it: the files, with the
// modules, classes, and functions in each and the step that writes each, and the person's go.
export function ShapeCard({ chat, item, onChanged }: Props) {
  const plan = planOn(chat.planning.plans, item.value);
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
      <ShapeFiles plan={plan} />
    </GateLine>
  );
}
