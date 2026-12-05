import { FileSignature } from "lucide-preact";
import { planOn } from "../../../shared/plans.ts";
import { FEATURES } from "../../../shared/roadmapCalls.ts";
import { count } from "../../parts/count.ts";
import type { ChatView, Proposed } from "../chat/view.ts";
import { ContractLines } from "./ContractLines.tsx";
import { GateLine } from "./GateLine.tsx";
import { kindOf } from "./words.ts";

interface Props {
  readonly chat: ChatView;
  readonly item: Proposed;
  readonly onChanged: () => void;
}
// The contract of a part or subpart where the session proposes it: what the thing can do when it
// is built, each line with where it comes from, and the person's go.
export function ContractCard({ chat, item, onChanged }: Props) {
  const plan = planOn(chat.planning.plans, item.value);
  if (!plan) return null;
  const kind = kindOf(plan);
  // The part's points that are asked now: their answers may change the contract.
  const open = chat.points.filter(
    (point) => point.part === plan.part && point.state === "open" && !point.waits,
  ).length;
  const { lines, elsewhere } = plan.contract;
  // A plan's page shows the contract as cards; its chat keeps the proposal to one line.
  const folded =
    chat.thread === null
      ? undefined
      : {
          open: "Show the contract",
          size: [
            count(lines.length, "line"),
            elsewhere.length > 0 && `${count(elsewhere.length, "thing")} other parts cover`,
          ]
            .filter(Boolean)
            .join(" · "),
        };
  return (
    <GateLine
      project={chat.project}
      item={item}
      icon={FileSignature}
      lead={`What the ${kind} can do when it is built. Read it before the session plans anything.`}
      accept="Accept the contract"
      hint={`To change a line, write in the chat what should change. Next, the session plans the ${kind}'s steps or subparts.`}
      held={
        open > 0
          ? `${count(open, "open point")}, asked below. Answer ${open === 1 ? "it" : "them"} to accept the contract.`
          : null
      }
      {...(folded ? { folded } : {})}
      onChanged={onChanged}
    >
      <ContractLines
        contract={plan.contract}
        parts={chat.planning.names}
        sources
        stage={plan.parent === null && chat.planning.roadmaps.of(plan.part) !== FEATURES}
      />
    </GateLine>
  );
}
