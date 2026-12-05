import { Link, useLocation } from "wouter-preact";
import { planOn } from "../../../shared/plans.ts";
import { FEATURES } from "../../../shared/roadmapCalls.ts";
import { FEATURE_ROADMAP } from "../../../shared/roadmaps.ts";
import {
  addPart,
  addTodo,
  editPart,
  movePart,
  type PartStanding,
  placeItems,
  planPart,
  setPart,
  setTodoDone,
  takeUpPoint,
} from "../../api/chat.ts";
import type { TaskGroup } from "../../api/tasks.ts";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { useRemembered } from "../../parts/Memory.tsx";
import { chatPath, planPagePath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { PlanCard } from "../board/PlanCard.tsx";
import type { Views } from "../board/steps.ts";
import type { Part } from "../chat/parts.ts";
import { type ChatView, heldRows } from "../chat/view.ts";
import { AddPart } from "./AddPart.tsx";
import { PartHolds, type Placing } from "./PartHolds.tsx";
import { PartRow } from "./PartRow.tsx";
import { ReworkHead } from "./ReworkHead.tsx";
import { RoadmapPicker } from "./RoadmapPicker.tsx";
import { heldWords, partNouns } from "./roadmapWords.ts";
import { Todos } from "./Todos.tsx";
import { useDragOrder } from "./useDragOrder.ts";

// The parts that are not on the list, by why.
const ASIDE: readonly { state: PartStanding; title: string }[] = [
  { state: "later", title: "Later" },
  { state: "dropped", title: "Dropped" },
];

interface Props {
  readonly project: string;
  readonly chat: ChatView;
  readonly groups: readonly TaskGroup[];
  readonly views: Views;
  readonly onChanged: () => void;
}
// The project's roadmap: its parts in the order they are to be done, each with its plan and with
// what the chat settled and left open for it; the parts set aside; the plans that belong to no
// part; and the to-dos. What is changed here is written into the chat's list of calls.
export function Roadmap({ project, chat, groups, views, onChanged }: Props) {
  const { todos, waits, roadmaps } = chat.roadmap;
  const action = useAction("The roadmap was not changed");
  const [, navigate] = useLocation();
  const fold = useGroups(`roadmap/${project}`);
  const [open, setOpen] = useRemembered<readonly string[]>(`roadmap/open/${project}`, []);
  const [which, setWhich] = useRemembered<string>(`roadmap/shown/${project}`, FEATURES);
  const shown = roadmaps.list.find((each) => each.id === which) ?? FEATURE_ROADMAP;
  const features = shown.kind === "features";
  const parts = chat.roadmap.parts.filter((part) => part.roadmap === shown.id);
  const [one, many] = partNouns(shown);
  const rework = chat.planning.holding;
  const asked = roadmaps.list.find((each) => each.id === chat.roadmap.waitsOn);
  const act = (change: () => Promise<unknown>) =>
    void action.run(async () => {
      await change();
      onChanged();
    });
  const listed = parts.filter((part) => part.state === "on" || part.state === "proposed");
  const drag = useDragOrder(
    listed.map((part) => part.id),
    (part, before) => act(() => movePart(project, part, before)),
  );
  const states = listed.map((part) => planOn(chat.plans, part.id)?.state);
  const built = states.filter((state) => state === "built").length;
  const inWork = states.filter((state) => state !== undefined && state !== "built").length;
  const planned = new Set(chat.roadmap.parts.map((part) => part.task));
  const loose = groups.filter((group) => !planned.has(group.task.id));
  const records = heldRows(
    chat.items.filter((item) => item.kind === "record").filter((item) => !item.replaced),
  );
  const points = chat.points.filter((point) => point.state !== "settled");
  const placing: Placing = {
    targets: parts.filter((part) => part.state !== "dropped"),
    busy: action.pending,
    place: (item, part) => act(() => placeItems(project, [item], part)),
    takeUp: (point) => act(() => takeUpPoint(project, point)),
  };
  // The records and open points that belong to no part.
  const apart = {
    records: records.filter((each) => each.part === null),
    points: points.filter((point) => point.part === null),
  };
  const row = (part: Part, at: number | null) => (
    <PartRow
      key={part.id}
      project={project}
      part={part}
      number={at === null ? null : at + 1}
      records={records.filter((each) => each.part === part.id || each.also.includes(part.id))}
      points={points.filter((point) => point.part === part.id)}
      group={groups.find((group) => group.task.id === part.task)}
      plan={planOn(chat.plans, part.id)}
      planning={chat.planning}
      onChanged={onChanged}
      views={views}
      open={open.includes(part.id)}
      onToggle={() =>
        setOpen(open.includes(part.id) ? open.filter((id) => id !== part.id) : [...open, part.id])
      }
      drag={at === null ? null : drag}
      placing={placing}
      acts={{
        busy: action.pending,
        // The plan is worked out on its own page, so starting it leads there.
        plan: () =>
          act(async () => {
            await planPart(project, part.id);
            navigate(planPagePath(project, part.id));
          }),
        set: (state) => act(() => setPart(project, part.id, state)),
        edit: ({ name, text, mock }) => act(() => editPart(project, part.id, name, text, mock)),
        up:
          at !== null && at > 0
            ? () => act(() => movePart(project, part.id, listed[at - 1]?.id ?? null))
            : undefined,
        down:
          at !== null && at < listed.length - 1
            ? () => act(() => movePart(project, part.id, listed[at + 2]?.id ?? null))
            : undefined,
      }}
    />
  );
  return (
    <div class="roadmap">
      <RoadmapPicker roadmaps={roadmaps.list} shown={shown.id} onShow={setWhich} />
      {!features && (
        <ReworkHead
          rework={shown}
          state={chat.planning.roadmapState(shown.id)}
          roadmaps={roadmaps}
          planning={chat.planning}
        />
      )}
      {features && rework && (
        <p class="roadmap-waits" data-tone="flag">
          {heldWords(rework)}
        </p>
      )}
      {waits !== null && (
        <p class="roadmap-waits" data-tone="start">
          {asked && asked.kind === "rework"
            ? `Stages proposed for the rework “${asked.name}” wait for your answer.`
            : "The session proposed parts for the roadmap. They wait for your answer."}{" "}
          <Link href={chatPath(project)}>Answer in the chat</Link>
        </p>
      )}
      {listed.length === 0 && (
        <p class="meta roadmap-blank">
          {features
            ? "No parts yet. The session names the project's parts in the chat, or you add one here."
            : "No stages yet. The session names the stages of the rework in the chat."}
        </p>
      )}
      {listed.length > 0 && (
        <p class="meta roadmap-sum">
          {count(listed.length, one, many)} · {listed.length - inWork - built} not planned ·{" "}
          {inWork} in work · {built} built
        </p>
      )}
      <ol class="parts">{listed.map(row)}</ol>
      {features && (
        <AddPart
          busy={action.pending}
          onAdd={({ name, text, mock }) => act(() => addPart(project, name, text, mock))}
        />
      )}
      <Failure of={action} />
      {ASIDE.map(({ state, title }) => {
        const here = parts.filter((part) => part.state === state);
        return (
          here.length > 0 && (
            <ListGroup
              key={state}
              title={title}
              facts={count(here.length, one, many)}
              folded={fold.folded(state, true)}
              onFold={() => fold.toggleFold(state, true)}
            >
              <ul class="parts">{here.map((part) => row(part, null))}</ul>
            </ListGroup>
          )
        );
      })}
      {features && parts.length > 0 && apart.records.length + apart.points.length > 0 && (
        <ListGroup
          title="No part"
          facts={[
            apart.records.length > 0 && count(apart.records.length, "entry", "entries"),
            apart.points.length > 0 && count(apart.points.length, "open point"),
          ]
            .filter(Boolean)
            .join(" · ")}
          folded={fold.folded("apart", true)}
          onFold={() => fold.toggleFold("apart", true)}
        >
          <div class="part-body apart">
            <PartHolds project={project} {...apart} part={null} placing={placing} />
          </div>
        </ListGroup>
      )}
      {features && loose.length > 0 && (
        <ListGroup
          title="Plans without a part"
          facts={count(loose.length, "plan")}
          folded={fold.folded("loose")}
          onFold={() => fold.toggleFold("loose")}
        >
          <div class="plan-cards">
            {loose.map((group) => (
              <PlanCard key={group.task.id} project={project} group={group} views={views} />
            ))}
          </div>
        </ListGroup>
      )}
      {features && (
        <Todos
          todos={todos}
          parts={listed}
          busy={action.pending}
          onAdd={(text, part) => act(() => addTodo(project, text, part))}
          onDone={(todo, done) => act(() => setTodoDone(project, todo, done))}
        />
      )}
    </div>
  );
}
