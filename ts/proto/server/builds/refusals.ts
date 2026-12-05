// What the build desk refuses with, said to whoever called it: the author at the page, or the
// coordinator, a session that has no page, no Git, and no Settings, and answers in its reply.
export type By = "person" | "session";

// The note of a step that Git could not save; the desk finds such a step by this start.
export const COMMIT_FAILED =
  "Git could not save this step. Once the Git error is resolved, send the step back. ";

export function refusals(by: By) {
  const coordinator = by === "session";
  return {
    stepChanged: coordinator
      ? "The step is not in a state this call can use. Read the steps with `build-steps`, then call again."
      : "This step has changed since the page was loaded. Reload the page.",
    previousUnsaved: coordinator
      ? "Git could not save the previous step, and only the author can resolve the Git error. Say so in your reply, and send that step back with `build-answer` once the author has resolved it."
      : "Git could not save the previous step. Resolve the Git error and send that step back before building this part.",
    noFolder: coordinator
      ? "This project has no folder to build in. Tell the author to choose one in Settings, then call `build-step` again."
      : "This project has no folder to build in. Choose one in Settings, then start again.",
    working: coordinator
      ? "A builder is already working on this part. Read `build-steps` to see when it has finished, then call again."
      : "A builder is already working on this part. Wait until it has finished.",
    takenBack: coordinator
      ? "Work is being taken back. Read `build-steps` to see when it has finished, then call again."
      : "Work is being taken back. Wait for it to finish, then try again.",
    needsApproval: coordinator
      ? "This step needs the author's approval of its plan again. Say so in your reply, and send the step back once the author has approved it."
      : "This step needs fresh approval. Review its plan before sending it back.",
    waitsForAnswer: coordinator
      ? "This step is waiting for the author's answer. Do not accept it; say in your reply that it waits for the author."
      : "This step is waiting for your answer. Review the build before accepting it.",
  };
}

// A refusal that comes from deeper than the desk, such as Git or the sandbox, is written for the
// author at the page. A coordinator gets it with what it can do: tell the author.
const FOR_THE_AUTHOR = /Settings|Reload the|Git error|Bubblewrap/u;
export const forCoordinator = (message: string) =>
  FOR_THE_AUTHOR.test(message) && !message.includes("the author")
    ? `${message} You cannot do this yourself: tell the author, and say in your reply that the step waits for them.`
    : message;
