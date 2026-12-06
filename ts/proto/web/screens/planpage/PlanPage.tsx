import { useMemo } from "preact/hooks";
import { Redirect, useSearch } from "wouter-preact";
import { currentStep } from "../../../shared/planSteps.ts";
import { planOn } from "../../../shared/plans.ts";
import { FEATURES } from "../../../shared/roadmapCalls.ts";
import { readChat } from "../../api/chat.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { planPagePath, stepPagePath } from "../../parts/taskPaths.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { usePageTitle } from "../../state/pageTitle.ts";
import { useScope } from "../../state/scope.ts";
import { PointsInBoxHere } from "../chat/pointsInBox.ts";
import { viewOf } from "../chat/view.ts";
import { useBuilding } from "../plan/useBuilding.ts";
import { bannerOf } from "./banner.ts";
import { CheckBox } from "./CheckBox.tsx";
import { cardsOf } from "./cards.ts";
import { WAIT_BOX } from "./carried.ts";
import { checkFound } from "./checkFound.ts";
import { PlanBanner } from "./PlanBanner.tsx";
import { PlanHead } from "./PlanHead.tsx";
import { RoundBox } from "./RoundBox.tsx";
import { BuildLine, StageCards } from "./StageCards.tsx";
import { TallyCards } from "./TallyCards.tsx";
import { decisionsTally, talksTally } from "./tally.ts";
import { WaitBox } from "./WaitBox.tsx";

const POLL_MS = 2000;

interface Props {
  readonly project: string;
  // The part or subpart whose plan this is.
  readonly of: string;
}
// The page of one plan as an overview: its title, what waits for the author, one card for each
// stage with a link to its page, the build, and the talks and decisions in short. The chat of
// each stage is on that stage's page. It is read again every two seconds.
export function PlanPage({ project, of }: Props) {
  const scope = useScope();
  const wantsChat = new URLSearchParams(useSearch()).has("chat");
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
  const found = useMemo(
    () => (plan && chat ? checkFound(plan, chat.planning.plans) : []),
    [plan, chat],
  );
  usePageTitle(plan ? `Plan of “${plan.name}”` : null);
  useBuilding(project, plan?.state === "building", loaded.reload);
  if (scope && project !== scope) return <Redirect to={planPagePath(scope, of)} />;
  if (loaded.error) return <Failure of={loaded} page />;
  if (!chat || !read) return null;
  if (!plan)
    return (
      <section class="screen plan-page">
        <p class="empty">
          This plan is not started. A part's plan starts from the roadmap, and a subpart's once the
          plan above it is accepted.
        </p>
      </section>
    );
  // The plan's page has no chat: an address that asks for it opens the chat of the step the plan is in.
  if (wantsChat)
    return (
      <Redirect
        to={`${stepPagePath(project, of, currentStep(chat.planning, of))}?chat${location.hash}`}
        replace
      />
    );
  const stage = chat.planning.roadmaps.of(plan.part) !== FEATURES;
  const cards = cardsOf(chat.planning, plan, read.events);
  const asked = chat.points.filter((point) => point.state === "open" && !point.waits).length;
  return (
    <Memory at={`plan/${project}/${of}`}>
      <PointsInBoxHere value={WAIT_BOX}>
        <article class="screen plan-page plan-overview">
          <PlanHead chat={chat} plan={plan} stage={stage} />
          <PlanBanner
            project={project}
            of={of}
            chat={chat}
            lines={bannerOf(cards)}
            held={asked > 0}
            onChanged={loaded.reload}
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
          <StageCards project={project} of={of} cards={cards} />
          <BuildLine project={project} planning={chat.planning} plan={plan} />
          <TallyCards
            project={project}
            of={of}
            talks={talksTally(read.events, chat.planning, of)}
            decisions={decisionsTally(chat.planning, of, chat.points, read.events)}
          />
        </article>
      </PointsInBoxHere>
    </Memory>
  );
}
