import { ChevronLeft } from "lucide-preact";
import { Link, useLocation } from "wouter-preact";
import { listProjects } from "../../api/records.ts";
import { openSession } from "../../api/sessions.ts";
import { listTasks, readTask } from "../../api/tasks.ts";
import { Button } from "../../parts/Button.tsx";
import { BriefReader } from "../../parts/brief/BriefReader.tsx";
import { useForget, useRemembered } from "../../parts/Memory.tsx";
import { launchPath, sessionPath } from "../../parts/sessionPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { AGENT_CHOICES } from "./states.ts";

interface Props {
  readonly project: string | undefined;
  readonly task: string | undefined;
  readonly onOpened: () => void;
}
// Starts a session: on a task, which hands it the task's brief, or on a project alone as a chat.
export function LaunchForm({ project: given, task, onOpened }: Props) {
  const [, navigate] = useLocation();
  const scope = useScope();
  const projects = useLoad(listProjects, []);
  const project = scope ?? given ?? projects.data?.[0] ?? "";
  const tasks = useLoad(
    async () =>
      project === ""
        ? []
        : (await listTasks(project))
            .flatMap((group) => [group.task, ...group.children])
            .filter((each) => each.state === "open"),
    [project],
  );
  const [agent, setAgent] = useRemembered("agent", AGENT_CHOICES[0]?.id ?? "");
  const [text, setText] = useRemembered("text", "");
  const forget = useForget();
  const action = useAction();
  const open = (seenBrief: boolean) =>
    action.run(async () => {
      const view = task ? await readTask(project, task) : null;
      const id = await openSession({
        project,
        task: view && {
          id: view.task.id,
          title: view.task.title,
          step: view.workflow?.position.step ?? "",
        },
        agent,
        text: text.trim(),
      });
      if (seenBrief || !task) forget();
      onOpened();
      navigate(sessionPath(project, id));
    });
  return (
    <article class="detail launch">
      <Link href="/sessions" class="back">
        <ChevronLeft size={16} aria-hidden="true" />
        Sessions
      </Link>
      <h2 class="question">Start a session</h2>
      <label>
        <span class="label">Project</span>
        <select
          value={project}
          disabled={scope !== null}
          onChange={(event) => navigate(launchPath(event.currentTarget.value))}
        >
          {(projects.data ?? []).map((each) => (
            <option key={each} value={each}>
              {each}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span class="label">Works on</span>
        <select
          value={task ?? ""}
          onChange={(event) => navigate(launchPath(project, event.currentTarget.value))}
        >
          <option value="">The project, as a chat with no task</option>
          {(tasks.data ?? []).map((each) => (
            <option key={each.id} value={each.id}>
              {each.kind === "plan" ? "Plan: " : ""}
              {each.title}
            </option>
          ))}
        </select>
      </label>
      <fieldset class="segments">
        <legend class="label">Agent</legend>
        {AGENT_CHOICES.map((choice) => (
          <button
            key={choice.id}
            type="button"
            class={choice.id === agent ? "on" : undefined}
            aria-pressed={choice.id === agent}
            onClick={() => setAgent(choice.id)}
          >
            {choice.label}
          </button>
        ))}
      </fieldset>
      <label>
        <span class="label">{task ? "A note beside the brief, if any" : "Your first message"}</span>
        <textarea rows={3} value={text} onInput={(event) => setText(event.currentTarget.value)} />
      </label>
      {task ? (
        <BriefReader
          key={task}
          project={project}
          task={task}
          label="Read the brief it gets"
          action={action}
          then={() => (
            <Button variant="primary" disabled={action.pending} onClick={() => void open(true)}>
              Launch
            </Button>
          )}
        />
      ) : (
        <Button
          variant="primary"
          disabled={action.pending || text.trim() === "" || project === ""}
          onClick={() => void open(false)}
        >
          Start the chat
        </Button>
      )}
      {action.error && <p class="error">{action.error}</p>}
    </article>
  );
}
