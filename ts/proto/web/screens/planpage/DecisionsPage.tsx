import { useMemo } from "preact/hooks";
import { Link, Redirect } from "wouter-preact";
import { readingOf } from "../../../shared/planRead.ts";
import { planOn } from "../../../shared/plans.ts";
import { readChat } from "../../api/chat.ts";
import { Memory } from "../../parts/Memory.tsx";
import { planPagePath } from "../../parts/taskPaths.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { usePageTitle } from "../../state/pageTitle.ts";
import { useScope } from "../../state/scope.ts";
import { viewOf } from "../chat/view.ts";
import { LevelTrail } from "../levels/LevelTrail.tsx";
import { PlanStrip } from "./PlanStrip.tsx";
import { QuestionsSection } from "./QuestionsSection.tsx";
import { ReadSection } from "./ReadSection.tsx";
import { StepChatLinks } from "./StepChats.tsx";
import { LoadFailed, NoPlan } from "./StepEmpty.tsx";
import { decisionsPath } from "./stageLinks.ts";

const POLL_MS = 2000;

interface Props {
  readonly project: string;
  readonly of: string;
}
// The questions and decisions of one plan, and what its session read, on a page of their own, a
// level below the plan's page. The chats of the plan's three stages are linked in its head.
export function DecisionsPage({ project, of }: Props) {
  const scope = useScope();
  const loaded = usePolled(
    () => readChat(project),
    [project],
    POLL_MS,
    true,
    "The questions and decisions did not load",
  );
  const read = loaded.data?.project === project ? loaded.data : null;
  const chat = useMemo(() => read && viewOf(read, of), [read, of]);
  const plan = chat ? planOn(chat.planning.plans, of) : undefined;
  usePageTitle(plan ? `Questions and decisions of “${plan.name}”` : null);
  if (scope && project !== scope) return <Redirect to={decisionsPath(scope, of)} />;
  if (loaded.error) return <LoadFailed of={loaded} />;
  if (!chat || !read) return null;
  if (!plan) return <NoPlan project={project} of={of} plans={chat.planning.plans} />;
  return (
    <Memory at={`decisions/${project}/${of}`}>
      <article class="screen step-page decisions-page">
        <LevelTrail
          project={project}
          plans={chat.planning.plans}
          plan={plan}
          here="Questions and decisions"
        />
        <h1>Questions and decisions of “{plan.name}”</h1>
        <p class="meta">
          <Link href={planPagePath(project, of)}>Open the plan</Link>
        </p>
        <StepChatLinks project={project} of={of} />
        <PlanStrip
          project={project}
          planning={chat.planning}
          plan={plan}
          working={chat.state === "working"}
          events={read.events}
        />
        <QuestionsSection chat={chat} of={of} events={read.events} onChanged={loaded.reload} />
        <ReadSection
          project={project}
          planning={chat.planning}
          reading={readingOf(read.events, of)}
        />
      </article>
    </Memory>
  );
}
