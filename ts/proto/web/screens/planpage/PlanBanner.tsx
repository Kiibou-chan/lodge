import { Link } from "wouter-preact";
import { stepPagePath } from "../../parts/taskPaths.ts";
import type { ChatView } from "../chat/view.ts";
import type { BannerLine } from "./banner.ts";
import { ConfirmGo } from "./ConfirmGo.tsx";
import { openWords } from "./cards.ts";
import { carriedBy } from "./carried.ts";
import { WaitGo } from "./WaitGo.tsx";

interface Props {
  readonly project: string;
  readonly of: string;
  readonly chat: ChatView;
  readonly lines: readonly BannerLine[];
  // Whether open points wait for her answers before the contract can be approved.
  readonly held: boolean;
  readonly onChanged: () => void;
}
// What waits for the author, one line each: a proposal with its answer buttons, and each stage
// the session approved that she has not confirmed. Nothing is drawn where nothing waits.
export function PlanBanner({ project, of, chat, lines, held, onChanged }: Props) {
  if (lines.length === 0) return null;
  const carried = carriedBy(chat, of);
  return (
    <section class="plan-banner" aria-label="What waits for you">
      {lines.map((line) =>
        line.kind === "answer" && carried ? (
          <WaitGo
            key={line.step}
            project={project}
            proposal={carried.proposal}
            level={carried.task.level}
            held={carried.task.level === "contract" && held}
            chatHref={`${stepPagePath(project, of, line.step)}?chat`}
            onChanged={onChanged}
          />
        ) : line.kind === "confirm" ? (
          <div key={line.step} class="plan-banner-line">
            <p>{line.text}</p>
            <span class="button-row">
              <ConfirmGo project={project} proposal={line.proposal} onChanged={onChanged} />
              <Link class="btn btn-plain" href={stepPagePath(project, of, line.step)}>
                {openWords(line.step)}
              </Link>
            </span>
          </div>
        ) : null,
      )}
    </section>
  );
}
