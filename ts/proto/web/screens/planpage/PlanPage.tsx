import { useMemo, useState } from "preact/hooks";
import { Redirect } from "wouter-preact";
import { readingOf } from "../../../shared/planRead.ts";
import { planOn } from "../../../shared/plans.ts";
import { FEATURES } from "../../../shared/roadmapCalls.ts";
import { termsOf } from "../../../shared/terms.ts";
import { readChat } from "../../api/chat.ts";
import { ChatBoxHere } from "../../parts/chat/chatBox.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PageWithChat } from "../../parts/PageWithChat.tsx";
import { planningPath, planPagePath } from "../../parts/taskPaths.ts";
import { TermsProvider } from "../../parts/term/TermsContext.tsx";
import { usePolled } from "../../parts/useLoad.ts";
import { usePageTitle } from "../../state/pageTitle.ts";
import { useScope } from "../../state/scope.ts";
import { ChatColumn, ChatState } from "../chat/ChatColumn.tsx";
import { PointsInBoxHere } from "../chat/pointsInBox.ts";
import { viewOf } from "../chat/view.ts";
import { useBuilding } from "../plan/useBuilding.ts";
import { InWaitBoxHere } from "../run/inWaitBox.ts";
import { ShownOnPageHere } from "../shape/shownOnPage.ts";
import { TalkAsks } from "../talk/TalkAsks.tsx";
import { TalkSection } from "../talk/TalkSection.tsx";
import { CheckBox } from "./CheckBox.tsx";
import { ContractSection } from "./ContractSection.tsx";
import { carriedBy, WAIT_BOX } from "./carried.ts";
import { checkFound } from "./checkFound.ts";
import { trailOf } from "./lineTrail.ts";
import { PlanChatHeld, PlanChatOutline } from "./PlanChatSides.tsx";
import { PlanHead } from "./PlanHead.tsx";
import { SECTION_GO, type SectionId, YoursHere } from "./PlanSection.tsx";
import { PlanStrip } from "./PlanStrip.tsx";
import { QuestionsSection } from "./QuestionsSection.tsx";
import { ReadSection } from "./ReadSection.tsx";
import { RoundBox } from "./RoundBox.tsx";
import { RowsSection } from "./RowsSection.tsx";
import { ShapeSection } from "./ShapeSection.tsx";
import { WaitBox } from "./WaitBox.tsx";
import { WaitGo } from "./WaitGo.tsx";

const POLL_MS = 2000;
// The section that shows what a task of a plan's run works out.
const SECTION_OF: Readonly<Record<"contract" | "plan" | "shape" | "questions", SectionId>> = {
  contract: "plan-contract",
  plan: "plan-rows",
  shape: "plan-shape",
  questions: "plan-questions",
};

interface Props {
  readonly project: string;
  // The part or subpart whose plan this is.
  readonly of: string;
}
// The page of one plan, with its planning chat as a column beside it: where the plan stands and
// what waits for the author at the top, then its contract, its rows, its shape of the code, its
// questions and decisions, and what its session read. It is read again every two seconds, as the
// chat is.
export function PlanPage({ project, of }: Props) {
  const scope = useScope();
  const loaded = usePolled(
    () => readChat(project),
    [project],
    POLL_MS,
    true,
    "The plan did not load",
  );
  const read = loaded.data?.project === project ? loaded.data : null;
  const chat = useMemo(() => read && viewOf(read, of), [read, of]);
  const plan = chat ? planOn(chat.planning.plans, of) : undefined;
  const [picked, setPicked] = useState<number | null>(null);
  const trail = useMemo(
    () => (plan && chat && picked !== null ? trailOf(plan, chat.planning.plans, picked) : null),
    [plan, chat, picked],
  );
  const found = useMemo(
    () => (plan && chat ? checkFound(plan, chat.planning.plans) : []),
    [plan, chat],
  );
  usePageTitle(plan ? `Plan of “${plan.name}”` : null);
  const { building } = useBuilding(project, plan?.state === "building", loaded.reload);
  if (scope && project !== scope) return <Redirect to={planPagePath(scope, of)} />;
  if (loaded.error) return <Failure of={loaded} page />;
  if (!chat || !read) return null;
  if (!plan)
    return (
      <section class="screen plan-page">
        <p class="empty">
          This plan is not started. A part's plan starts from its row on the roadmap, and a
          subpart's once the plan above it is accepted.
        </p>
      </section>
    );
  const reading = readingOf(read.events, of);
  const stage = chat.planning.roadmaps.of(plan.part) !== FEATURES;
  const carried = carriedBy(chat, of);
  const asked = chat.points.filter((point) => point.state === "open" && !point.waits).length;
  const sorting = chat.planning.questions(of).stage === "sorting";
  // A contract waits for the answers to the points asked about the part, as its card in the chat
  // does.
  const yours = carried
    ? {
        id: SECTION_OF[carried.task.level],
        go: (
          <>
            <TalkAsks events={read.events} of={of} level={carried.task.level} />
            <WaitGo
              project={project}
              proposal={carried.proposal}
              held={carried.task.level === "contract" && asked > 0}
              chatHref={planningPath(project, of)}
              onChanged={loaded.reload}
            />
          </>
        ),
      }
    : sorting
      ? { id: SECTION_OF.questions, go: null }
      : null;
  return (
    <Memory at={`plan/${project}/${of}`}>
      <ChatBoxHere>
        <PointsInBoxHere value={WAIT_BOX}>
          <PageWithChat
            title="Planning chat"
            state={<ChatState chat={chat} />}
            holds={chat.items.length}
            sides={{
              left: <PlanChatOutline chat={chat} events={read.events} of={of} />,
              right: <PlanChatHeld chat={chat} events={read.events} of={of} />,
            }}
            chat={
              <ShownOnPageHere value={{ of, at: "plan-shape" }}>
                <InWaitBoxHere value={carried && { proposal: carried.proposal.id, at: SECTION_GO }}>
                  <ChatColumn read={read} chat={chat} of={of} onChanged={loaded.reload} />
                </InWaitBoxHere>
              </ShownOnPageHere>
            }
          >
            <article class="screen plan-page">
              <PlanHead chat={chat} plan={plan} yours={yours?.id ?? null} stage={stage} />
              <PlanStrip
                project={project}
                planning={chat.planning}
                plan={plan}
                working={chat.state === "working"}
              />
              <WaitBox chat={chat} plan={plan} onChanged={loaded.reload} />
              <RoundBox
                project={project}
                plan={plan}
                noun={stage ? "stage" : "part"}
                on={chat.roadmap.parts.find((part) => part.id === plan.part)?.state === "on"}
                onChanged={loaded.reload}
              />
              <CheckBox found={found} />
              <YoursHere value={yours}>
                <TalkSection
                  project={project}
                  planning={chat.planning}
                  of={of}
                  events={read.events}
                  working={chat.state === "working"}
                  onChanged={loaded.reload}
                />
                <TermsProvider terms={termsOf(read.events)}>
                  <ContractSection
                    project={project}
                    planning={chat.planning}
                    plan={plan}
                    found={found}
                    trail={trail}
                    onPick={setPicked}
                    onChanged={loaded.reload}
                    stage={stage && plan.parent === null}
                  />
                </TermsProvider>
                <RowsSection
                  project={project}
                  planning={chat.planning}
                  plan={plan}
                  building={building}
                  trail={trail}
                  onPick={setPicked}
                  onChanged={loaded.reload}
                />
                <ShapeSection chat={chat} plan={plan} found={found} line={trail?.line ?? null} />
                <QuestionsSection
                  chat={chat}
                  of={of}
                  events={read.events}
                  onChanged={loaded.reload}
                />
                <ReadSection project={project} planning={chat.planning} reading={reading} />
              </YoursHere>
            </article>
          </PageWithChat>
        </PointsInBoxHere>
      </ChatBoxHere>
    </Memory>
  );
}
