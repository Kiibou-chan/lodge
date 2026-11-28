let launching = null;
async function answered(pending) {
  await result(pending);
  await waiting();
  await sessions();
}
function launchedText(answer) {
  if (answer.kind === "started") return `Session ${answer.session} started on ${answer.machine}.`;
  if (answer.kind === "waiting") return `The start waits for you as item ${answer.item}.`;
  return `The launch was refused: ${answer.why}`;
}
// Launch reads the brief first; the launch names the last event of the task it showed.
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
function startControls(entry, item) {
  const project = item.project;
  button(entry, "Read the brief", async () => {
    const read = await result(api.launchRead({ project, task: item.task.id }));
    shown.replaceChildren();
    element("pre", read.brief, shown);
    button(shown, "Launch", async () => {
      const answer = await result(api.accept({ project, item: item.item, seen: read.seen }));
      await waiting();
      await sessions();
      byId("status").textContent = launchedText(answer);
    });
  });
  button(entry, "Dismiss", () => answered(api.dismiss({ project, item: item.item })));
  const shown = element("div", "", entry);
}
// Stopping the session closes its started item.
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
function startedControls(entry, item) {
  button(entry, "Confirm", () => answered(api.confirm({ project: item.project, item: item.item })));
  button(entry, "Stop", () => answered(api.stop({ project: item.project, session: item.session })));
}
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
async function machines() {
  const list = byId("machines");
  list.replaceChildren();
  const online = new Map((await result(api.online())).map((m) => [m.id, m]));
  for (const machine of await result(api.machines())) {
    const item = element("li", `${machine.label} (${machine.id})`, list);
    detail(item, "A second link replaced a live one at", machine.linkReplaced);
    const link = online.get(machine.id);
    if (link) element("p", `Online; sessions its runner holds: ${link.live}`, item);
    if (machine.revoked) detail(item, "Revoked", machine.revoked);
    else
      button(item, "Revoke", async () => {
        await result(api.machineRevoke({ machine: machine.id }));
        await machines();
      });
  }
}
// The server's one line on why the session ended, the agent's words quoted and labelled as theirs.
function endedLine(item, why) {
  if (typeof why === "string" && why !== "")
    element("p", `${why.charAt(0).toUpperCase()}${why.slice(1)}`, item);
}
// The person's reply in the session's thread, which lodge relays to the session.
function replyForm(item, project, session) {
  const form = element("form", "", item);
  const field = element("input", "", element("label", "Reply", form));
  field.required = true;
  field.autocomplete = "off";
  element("button", "Send", form).type = "submit";
  form.addEventListener(
    "submit",
    action(async () => {
      await result(api.reply({ project, thread: session.thread, text: field.value }));
      field.value = "";
      byId("status").textContent =
        `Your reply is in the thread of session ${session.session}; it reaches the session when its runner is connected.`;
    }),
  );
}
function sessionLine(list, project, session) {
  const item = element(
    "li",
    `${project}: ${session.session}, ${session.agent} on ${session.task}, machine ${session.machine}, started by ${session.starter}, depth ${session.depth}`,
    list,
  );
  if (session.live) {
    button(item, "Stop", async () => {
      const stopped = await result(api.stop({ project, session: session.session }));
      await sessions();
      if (!stopped.length)
        byId("status").textContent = `Session ${session.session} had already ended.`;
    });
    if (session.mine) replyForm(item, project, session);
  } else element("p", "Ended", item);
  endedLine(item, session.whyEnded);
}
async function projectSessions(list, project) {
  let answer;
  try {
    answer = await result(api.sessions({ project }));
  } catch (error) {
    element("li", `${project}: the sessions could not be read: ${error.message}`, list);
    return;
  }
  const held = answer.starts === "held";
  const setting = element(
    "li",
    held
      ? `${project}: sessions' starts wait for me`
      : `${project}: sessions start sessions at once`,
    list,
  );
  button(setting, held ? "Let them start at once" : "Hold them for me", async () => {
    await result(api.startsSet({ project, value: held ? "at-once" : "held" }));
    await sessions();
  });
  for (const session of answer.sessions) sessionLine(list, project, session);
}
async function sessions() {
  const list = byId("sessions");
  list.replaceChildren();
  for (const project of await result(api.projects())) await projectSessions(list, project);
}
function launchForgotten() {
  byId("launch").hidden = true;
  byId("launch-brief").textContent = "";
  launching = null;
}
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
function sessionsSignedOut() {
  byId("sessions").replaceChildren();
  launchForgotten();
}
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
function sessionListeners() {
  byId("launch").hidden = true;
  for (const field of ["launch-project", "launch-task", "launch-agent"])
    for (const event of ["input", "change"]) byId(field).addEventListener(event, launchForgotten);
  byId("launch-form").addEventListener(
    "submit",
    action(async () => {
      launchForgotten();
      const project = byId("launch-project").value,
        task = byId("launch-task").value;
      const read = await result(api.launchRead({ project, task }));
      byId("launch-brief").textContent = read.brief;
      launching = {
        project,
        task,
        agent: byId("launch-agent").value,
        subject: null,
        seen: read.seen,
      };
      byId("launch").hidden = false;
    }),
  );
  byId("launch").addEventListener(
    "click",
    action(async () => {
      const answer = await result(api.launch(launching));
      launchForgotten();
      await waiting();
      await sessions();
      byId("status").textContent = launchedText(answer);
    }),
  );
}
