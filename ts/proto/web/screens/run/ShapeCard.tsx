import { Shapes } from "lucide-preact";
import { planOn } from "../../../shared/plans.ts";
import type { ChatView, Proposed } from "../chat/view.ts";
import { GateLine } from "./GateLine.tsx";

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
  const steps = new Map(plan.steps.map((step, at) => [step.id, `${at + 1}, ${step.name}`]));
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
    </GateLine>
  );
}
