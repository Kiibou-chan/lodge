import { useMemo, useState } from "preact/hooks";
import { Link, Redirect } from "wouter-preact";
import { passedSteps } from "../../../shared/building.ts";
import type { PlanStep } from "../../../shared/planSteps.ts";
import { planOn } from "../../../shared/plans.ts";
import { FEATURES } from "../../../shared/roadmapCalls.ts";
import { termsOf } from "../../../shared/terms.ts";
import { readChat } from "../../api/chat.ts";
import { ChatBoxHere } from "../../parts/chat/chatBox.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PageWithChat } from "../../parts/PageWithChat.tsx";
import { planPagePath, stepPagePath } from "../../parts/taskPaths.ts";
import { TermsProvider } from "../../parts/term/TermsContext.tsx";
import { usePolled } from "../../parts/useLoad.ts";
import { usePageTitle } from "../../state/pageTitle.ts";
import { useScope } from "../../state/scope.ts";
import { ChatColumn, ChatState } from "../chat/ChatColumn.tsx";
import { viewOf } from "../chat/view.ts";
import { LevelTrail } from "../levels/LevelTrail.tsx";
import { PassedHere } from "../plan/passedHere.ts";
import { useBuilding } from "../plan/useBuilding.ts";
import { ShownOnPageHere } from "../shape/shownOnPage.ts";
import { ContractSection } from "./ContractSection.tsx";
import { cardsOf } from "./cards.ts";
import { carriedBy } from "./carried.ts";
import { checkFound } from "./checkFound.ts";
import { trailOf } from "./lineTrail.ts";
import { PlanChatHeld, PlanChatOutline } from "./PlanChatSides.tsx";
import { RowsSection } from "./RowsSection.tsx";
import { StageChip, StageConfirm } from "./StageState.tsx";
import { CHAT_NAMES, StepChatLinks } from "./StepChats.tsx";
import { LoadFailed, NoPlan } from "./StepEmpty.tsx";
import { WaitGo } from "./WaitGo.tsx";

const POLL_MS = 2000;
const PAGES = {
  contract: { title: "Contract", at: "plan-contract", words: "The contract" },
  plan: { title: "Steps", at: "plan-rows", words: "The steps" },
} as const;

interface Props {
  readonly project: string;
  readonly of: string;
  readonly step: Exclude<PlanStep, "shape">;
}
// The contract or the steps of one plan on a page of its own, a level below the plan's page, with
// the chat of that step beside it.
export function StepPage({ project, of, step }: Props) {
  const scope = useScope();
  const loaded = usePolled(
    () => readChat(project),
    [project],
    POLL_MS,
    true,
    `${PAGES[step].words} did not load`,
  );
  const read = loaded.data?.project === project ? loaded.data : null;
  const whole = useMemo(() => read && viewOf(read, of), [read, of]);
  const chat = useMemo(() => read && viewOf(read, of, step), [read, of, step]);
  const plan = whole ? planOn(whole.planning.plans, of) : undefined;
  const [picked, setPicked] = useState<number | null>(null);
  const trail = useMemo(
    () => (plan && whole && picked !== null ? trailOf(plan, whole.planning.plans, picked) : null),
    [plan, whole, picked],
  );
  const found = useMemo(
    () => (plan && whole ? checkFound(plan, whole.planning.plans) : []),
    [plan, whole],
  );
  usePageTitle(plan ? `${PAGES[step].title} of “${plan.name}”` : null);
  const { building } = useBuilding(project, plan?.state === "building", loaded.reload);
  if (scope && project !== scope) return <Redirect to={stepPagePath(scope, of, step)} />;
  if (loaded.error) return <LoadFailed of={loaded} />;
  if (!whole || !chat || !read) return null;
  if (!plan) return <NoPlan project={project} of={of} plans={whole.planning.plans} />;
  const carried = carriedBy(whole, of);
  const asked = whole.points.filter((point) => point.state === "open" && !point.waits).length;
  const waiting = carried?.task.level === step ? carried : null;
  const card = cardsOf(whole.planning, plan, read.events).find((each) => each.step === step);
  return (
    <Memory at={`${step}/${project}/${of}`}>
      <ChatBoxHere>
        <PageWithChat
          title={CHAT_NAMES[step]}
          state={<ChatState chat={chat} />}
          holds={chat.items.length}
          links={<StepChatLinks project={project} of={of} here={step} />}
          sides={{
            left: <PlanChatOutline chat={chat} events={read.events} of={of} />,
            right: <PlanChatHeld chat={chat} events={read.events} of={of} />,
          }}
          chat={
            <ShownOnPageHere value={{ of, at: PAGES[step].at }}>
              <ChatColumn read={read} chat={chat} of={of} step={step} onChanged={loaded.reload} />
            </ShownOnPageHere>
          }
        >
          <PassedHere value={passedSteps(read.events)}>
            <article class="screen step-page">
              <LevelTrail
                project={project}
                plans={whole.planning.plans}
                plan={plan}
                here={PAGES[step].title}
              />
              <h1>
                {PAGES[step].title} of “{plan.name}”
                <StageChip card={card} />
              </h1>
              <StageConfirm project={project} card={card} onChanged={loaded.reload} />
              <p class="meta">
                <Link href={planPagePath(project, of)}>Open the plan</Link>
              </p>
              {waiting && (
                <WaitGo
                  project={project}
                  proposal={waiting.proposal}
                  level={waiting.task.level}
                  held={step === "contract" && asked > 0}
                  chatHref={stepPagePath(project, of, step)}
                  onChanged={loaded.reload}
                />
              )}
              {step === "contract" ? (
                <TermsProvider terms={termsOf(read.events)}>
                  <ContractSection
                    project={project}
                    planning={whole.planning}
                    plan={plan}
                    found={found}
                    trail={trail}
                    onPick={setPicked}
                    onChanged={loaded.reload}
                    stage={
                      whole.planning.roadmaps.of(plan.part) !== FEATURES && plan.parent === null
                    }
                  />
                </TermsProvider>
              ) : (
                <RowsSection
                  project={project}
                  planning={whole.planning}
                  plan={plan}
                  building={building}
                  trail={trail}
                  onPick={setPicked}
                  onChanged={loaded.reload}
                />
              )}
            </article>
          </PassedHere>
        </PageWithChat>
      </ChatBoxHere>
    </Memory>
  );
}
