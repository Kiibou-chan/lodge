import { Link } from "wouter-preact";
import { stepPagePath } from "../../parts/taskPaths.ts";
import type { ChatView } from "../chat/view.ts";
import { answerable, type BannerLine } from "./banner.ts";
import { ConfirmGo } from "./ConfirmGo.tsx";
import { openWords } from "./cards.ts";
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
// the session approved that she has not confirmed. A proposal the chat does not yet ask her about
// shows its line and a link without answer buttons. Nothing is drawn where nothing waits.
export function PlanBanner({ project, of, chat, lines, held, onChanged }: Props) {
  if (lines.length === 0) return null;
  return (
    <section class="plan-banner" aria-label="What waits for you">
      {lines.map((line) => {
        const open = (
          <Link class="btn btn-plain" href={stepPagePath(project, of, line.step)}>
            {openWords(line.step)}
          </Link>
        );
        if (line.kind === "confirm")
          return (
            <div key={line.step} class="plan-banner-line">
              <p>{line.text}</p>
              <span class="button-row">
                <ConfirmGo project={project} proposal={line.proposal} onChanged={onChanged} />
                {open}
              </span>
            </div>
          );
        const proposal = answerable(chat.items, line);
        return proposal ? (
          <WaitGo
            key={line.step}
            project={project}
            proposal={proposal}
            level={line.step}
            held={line.step === "contract" && held}
            chatHref={`${stepPagePath(project, of, line.step)}?chat`}
            banner={{
              text: proposal.text,
              openHref: stepPagePath(project, of, line.step),
              openWords: openWords(line.step),
            }}
            onChanged={onChanged}
          />
        ) : (
          <div key={line.step} class="plan-banner-line">
            <p>{line.text}</p>
            <span class="button-row">{open}</span>
          </div>
        );
      })}
    </section>
  );
}
