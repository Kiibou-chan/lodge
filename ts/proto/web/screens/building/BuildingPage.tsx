import { useMemo } from "preact/hooks";
import { Link, Redirect } from "wouter-preact";
import { buildingOf, buildStarted, buildThread, passedSteps } from "../../../shared/building.ts";
import { WITHOUT_KEY } from "../../../shared/sessions.ts";
import { startBuild, stopPlanBuilders } from "../../api/builds.ts";
import { readChat, stopTurn } from "../../api/chat.ts";
import { readSettings, setSetting } from "../../api/settings.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PageWithChat } from "../../parts/PageWithChat.tsx";
import { buildingPath, planPagePath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { useLoad, usePolled } from "../../parts/useLoad.ts";
import { usePageTitle } from "../../state/pageTitle.ts";
import { useScope } from "../../state/scope.ts";
import { ChatColumn, ChatState } from "../chat/ChatColumn.tsx";
import { viewOf } from "../chat/view.ts";
import { useBuilding } from "../plan/useBuilding.ts";
import { BuildingHead } from "./BuildingHead.tsx";
import { BuildingSteps } from "./BuildingSteps.tsx";

const POLL_MS = 2000;

interface Props {
  readonly project: string;
  // The part or subpart whose finished plan is built.
  readonly of: string;
}
// The build of a finished plan, with its coordinator's chat as a column beside it: the steps with
// how each builds, and in the head the start, the stop, and the switch for building without her.
export function BuildingPage({ project, of }: Props) {
  const scope = useScope();
  const loaded = usePolled(
    () => readChat(project),
    [project],
    POLL_MS,
    true,
    "The build did not load. Reload the page to try again.",
  );
  const read = loaded.data?.project === project ? loaded.data : null;
  const thread = buildThread(of);
  const chat = useMemo(() => read && viewOf(read, thread), [read, thread]);
  const settings = useLoad(() => readSettings({ project }), [project]);
  const value = settings.data?.values[WITHOUT_KEY];
  const without = (value?.own ?? value?.above.value) === "on";
  const building = useMemo(
    () => (read && chat ? buildingOf(chat.planning, of, passedSteps(read.events), without) : null),
    [read, chat, of, without],
  );
  const progress = useBuilding(project, true, loaded.reload);
  const acts = {
    start: useAction("The build did not start. Try again."),
    stop: useAction("The builders did not stop. Try again."),
    without: useAction("Running without you was not changed. Try again."),
  };
  usePageTitle(building ? `Build of “${building.name}”` : null);
  if (scope && project !== scope) return <Redirect to={buildingPath(scope, of)} />;
  if (loaded.error) return <Failure of={loaded} page />;
  if (!read || !chat) return null;
  if (!building)
    return (
      <section class="screen plan-page">
        <p class="empty">
          This plan is not approved yet, so there is nothing to build. Approve the plan, then start
          its build here. <Link href={planPagePath(project, of)}>Open the plan</Link>.
        </p>
      </section>
    );
  const changed = () => {
    loaded.reload();
    progress.reload();
  };
  return (
    <Memory at={`building/${project}/${of}`}>
      <PageWithChat
        title="Chat with the coordinator"
        state={<ChatState chat={chat} />}
        holds={chat.items.length}
        chat={<ChatColumn read={read} chat={chat} of={thread} onChanged={loaded.reload} />}
      >
        <article class="screen plan-page">
          <BuildingHead
            project={project}
            building={building}
            progress={progress.building}
            working={chat.state === "working"}
            without={without}
            begun={buildStarted(read.events, of)}
            acts={acts}
            onStart={() => void acts.start.run(() => startBuild(project, of).then(changed))}
            onStop={() =>
              void acts.stop.run(async () => {
                if (chat.state === "working") await stopTurn(project, thread);
                await stopPlanBuilders(project, of);
                changed();
              })
            }
            onWithout={(on) =>
              void acts.without.run(() =>
                setSetting({ project }, WITHOUT_KEY, on ? "on" : "off").then(settings.reload),
              )
            }
          />
          <BuildingSteps project={project} building={building} without={without} />
        </article>
      </PageWithChat>
    </Memory>
  );
}
