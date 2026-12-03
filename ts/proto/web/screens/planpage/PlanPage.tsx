import { useMemo, useState } from "preact/hooks";
import { Link, Redirect } from "wouter-preact";
import { readingOf } from "../../../shared/planRead.ts";
import { planOn } from "../../../shared/plans.ts";
import { readChat } from "../../api/chat.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PageWithChat } from "../../parts/PageWithChat.tsx";
import { planningPath, planPagePath } from "../../parts/taskPaths.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { ChatColumn, ChatState } from "../chat/ChatColumn.tsx";
import { PointsInBoxHere } from "../chat/pointsInBox.ts";
import { viewOf } from "../chat/view.ts";
import { useBuilding } from "../plan/useBuilding.ts";
import { InWaitBoxHere } from "../run/inWaitBox.ts";
import { ShownOnPageHere } from "../shape/shownOnPage.ts";
import { CheckBox } from "./CheckBox.tsx";
import { ContractSection } from "./ContractSection.tsx";
import { carriedBy, WAIT_BOX } from "./carried.ts";
import { checkFound } from "./checkFound.ts";
import { trailOf } from "./lineTrail.ts";
import { PlanHead } from "./PlanHead.tsx";
import { PlanStrip } from "./PlanStrip.tsx";
import { QuestionsSection } from "./QuestionsSection.tsx";
import { ReadSection } from "./ReadSection.tsx";
import { RowsSection } from "./RowsSection.tsx";
import { ShapeSection } from "./ShapeSection.tsx";
import { WaitBox } from "./WaitBox.tsx";

const POLL_MS = 2000;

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
  const carried = carriedBy(chat, of);
  return (
    <Memory at={`plan/${project}/${of}`}>
      <PointsInBoxHere value={WAIT_BOX}>
        <PageWithChat
          title="Planning chat"
          state={<ChatState chat={chat} />}
          links={<Link href={planningPath(project, of)}>Open on its own</Link>}
          chat={
            <ShownOnPageHere value={{ of, at: "plan-shape" }}>
              <InWaitBoxHere value={carried && { proposal: carried.proposal.id, at: WAIT_BOX }}>
                <ChatColumn read={read} chat={chat} of={of} onChanged={loaded.reload} />
              </InWaitBoxHere>
            </ShownOnPageHere>
          }
        >
          <article class="screen plan-page">
            <PlanHead chat={chat} plan={plan} />
            <PlanStrip planning={chat.planning} plan={plan} working={chat.state === "working"} />
            <WaitBox chat={chat} plan={plan} building={building} onChanged={loaded.reload} />
            <CheckBox found={found} />
            <ContractSection
              project={project}
              planning={chat.planning}
              plan={plan}
              found={found}
              trail={trail}
              onPick={setPicked}
              onChanged={loaded.reload}
            />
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
            <QuestionsSection chat={chat} of={of} events={read.events} onChanged={loaded.reload} />
            <ReadSection project={project} planning={chat.planning} reading={reading} />
          </article>
        </PageWithChat>
      </PointsInBoxHere>
    </Memory>
  );
}
