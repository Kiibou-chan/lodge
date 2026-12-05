import { call } from "../../api/client.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { usePolled } from "../../parts/useLoad.ts";

interface Request {
  readonly id: string;
  readonly kind: "command" | "repository" | "sandbox";
  readonly text: string;
}

interface Props {
  readonly project: string;
  // Called after an answer is saved, so that a page that shows the approvals can read them again.
  readonly onAnswered?: () => void;
}
const SANDBOX_QUESTION =
  "The sandbox could not start. It keeps build commands inside the project folder and uses Bubblewrap, a Linux tool. Run this project’s build commands without it?";
const QUESTIONS = {
  repository: "Trust this Git repository?",
  command: "Run this command?",
} as const;

export function CommandPermissions({ project, onAnswered }: Props) {
  const requests = usePolled(
    () => call<readonly Request[]>("build-permissions", { project }),
    [project],
    2000,
  );
  const action = useAction("The build approval did not change. Try again.");
  const answer = (id: string, value: string) =>
    void action.run(async () => {
      await call("build-permission-answer", { project, id, answer: value });
      requests.reload();
      onAnswered?.();
    });
  const button = (id: string, value: string, label: string) => (
    <Button disabled={action.pending} onClick={() => answer(id, value)}>
      {label}
    </Button>
  );
  if (!requests.data?.length) return null;
  return (
    <section class="build-section">
      <h2>Build approvals</h2>
      <ul class="cards">
        {requests.data.map(({ id, kind, text }) => (
          <li key={id} class="card">
            <p>{kind === "sandbox" ? SANDBOX_QUESTION : QUESTIONS[kind]}</p>
            {kind !== "sandbox" && <pre class="build-output">{text}</pre>}
            <div class="step-acts">
              {kind === "sandbox" ? (
                <>
                  {button(id, "disable", "Run without the sandbox in this project")}
                  {button(id, "keep", "Keep the sandbox on")}
                </>
              ) : (
                <>
                  {button(id, "once", kind === "repository" ? "Trust this once" : "Run this once")}
                  {button(
                    id,
                    "always",
                    kind === "repository"
                      ? "Always trust this repository in this project"
                      : "Always run this command in this project",
                  )}
                  {button(id, "all", "Run every command in this project without asking")}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      <Failure of={action} />
    </section>
  );
}
