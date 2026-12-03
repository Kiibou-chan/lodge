import { Link } from "wouter-preact";
import type { Held, WaitingItem } from "../../../api/types.ts";
import { chatPath, planPagePath } from "../../../parts/taskPaths.ts";
import { ConfirmAnswer } from "./ConfirmAnswer.tsx";
import { GoAnswer } from "./GoAnswer.tsx";
import { HeldAnswer } from "./HeldAnswer.tsx";
import { PartAnswer } from "./PartAnswer.tsx";
import { FlagAnswer, StartAnswer, StartedAnswer } from "./StartAnswers.tsx";
import { ThreadAnswer } from "./ThreadAnswer.tsx";

interface Props {
  readonly item: WaitingItem;
  readonly held: Held | undefined;
}
export function AnswerPanel({ item, held }: Props) {
  switch (item.kind) {
    case "part":
      return <PartAnswer item={item} />;
    case "proposal":
      return (
        <p>
          {item.thread ? (
            <Link class="btn btn-primary" href={planPagePath(item.project, item.thread)}>
              Open the plan
            </Link>
          ) : (
            <Link class="btn btn-primary" href={`${chatPath(item.project)}#${item.proposal}`}>
              Open in the chat
            </Link>
          )}
        </p>
      );
    case "thread":
      return <ThreadAnswer item={item} />;
    case "decision to confirm":
      return <ConfirmAnswer item={item} />;
    case "held draft":
      return <HeldAnswer item={item} held={held} />;
    case "go":
      return <GoAnswer item={item} />;
    case "flag":
      return <FlagAnswer item={item} />;
    case "start":
      return <StartAnswer item={item} />;
    case "started":
      return <StartedAnswer item={item} />;
  }
}
