import { useMemo } from "preact/hooks";
import { Redirect } from "wouter-preact";
import { planOn } from "../../../shared/plans.ts";
import { readChat } from "../../api/chat.ts";
import { Memory } from "../../parts/Memory.tsx";
import { PageWithChat } from "../../parts/PageWithChat.tsx";
import { shapePagePath } from "../../parts/taskPaths.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { usePageTitle } from "../../state/pageTitle.ts";
import { useScope } from "../../state/scope.ts";
import { ChatColumn, ChatState } from "../chat/ChatColumn.tsx";
import { viewOf } from "../chat/view.ts";
import { CHAT_NAMES, StepChatLinks } from "../planpage/StepChats.tsx";
import { LoadFailed, NoPlan, NoShape } from "../planpage/StepEmpty.tsx";
import { gateWords } from "../planpage/words.ts";
import { shapeProposal } from "../shape/approval.ts";
import { ShapeApproval } from "../shape/ShapeApproval.tsx";
import { ShapeView } from "../shape/ShapeView.tsx";
import { ShownOnPageHere } from "../shape/shownOnPage.ts";
import { LevelTrail } from "./LevelTrail.tsx";

const POLL_MS = 2000;
const SHOWN_AT = "shape-page";

interface Props {
  readonly project: string;
  readonly of: string;
}
// The shape of the code of one plan on a page of its own, the level below the plan's page, with
// the planning chat beside it.
export function ShapePage({ project, of }: Props) {
  const scope = useScope();
  const loaded = usePolled(
    () => readChat(project),
    [project],
    POLL_MS,
    true,
    "The shape of the code did not load",
  );
  const read = loaded.data?.project === project ? loaded.data : null;
  const whole = useMemo(() => read && viewOf(read, of), [read, of]);
  const chat = useMemo(() => read && viewOf(read, of, "shape"), [read, of]);
  const plan = whole ? planOn(whole.planning.plans, of) : undefined;
  usePageTitle(plan ? `Shape of the code of “${plan.name}”` : null);
  if (scope && project !== scope) return <Redirect to={shapePagePath(scope, of)} />;
  if (loaded.error) return <LoadFailed of={loaded} />;
  if (!whole || !chat || !read) return null;
  if (!plan) return <NoPlan project={project} of={of} plans={whole.planning.plans} />;
  const stands = gateWords(plan.shape);
  const waiting = shapeProposal(whole, of);
  return (
    <Memory at={`shape/${project}/${of}`}>
      <PageWithChat
        title={CHAT_NAMES.shape}
        state={<ChatState chat={chat} />}
        holds={chat.items.length}
        links={<StepChatLinks project={project} of={of} here="shape" />}
        chat={
          <ShownOnPageHere value={{ of, at: SHOWN_AT }}>
            <ChatColumn read={read} chat={chat} of={of} step="shape" onChanged={loaded.reload} />
          </ShownOnPageHere>
        }
      >
        <article class="screen shape-page" id={SHOWN_AT}>
          <LevelTrail
            project={project}
            plans={whole.planning.plans}
            plan={plan}
            here="Shape of the code"
          />
          <h1>
            Shape of the code of “{plan.name}”
            {stands && (
              <span class="step-chip" data-tone={stands.tone}>
                {stands.text}
              </span>
            )}
          </h1>
          {waiting && (
            <ShapeApproval project={project} proposal={waiting} of={of} onChanged={loaded.reload} />
          )}
          {plan.shape.files.length === 0 ? (
            <NoShape project={project} of={of} />
          ) : (
            <ShapeView plan={plan} chat={whole} />
          )}
        </article>
      </PageWithChat>
    </Memory>
  );
}
