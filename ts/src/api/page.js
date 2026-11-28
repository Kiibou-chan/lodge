const byId = (id) => document.getElementById(id);
const json = (body = {}) => ({
  method: "POST",
  credentials: "same-origin",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const api = {
  me: () => fetch("/api/v1/me", json()),
  registerOptions: (body) => fetch("/api/v1/register-options", json(body)),
  register: (body) => fetch("/api/v1/register", json(body)),
  signInOptions: () => fetch("/api/v1/sign-in-options", json()),
  signIn: (body) => fetch("/api/v1/sign-in", json(body)),
  signOut: () => fetch("/api/v1/sign-out", json()),
  tokens: () => fetch("/api/v1/tokens", json()),
  issue: (body) => fetch("/api/v1/token-issue", json(body)),
  revoke: (body) => fetch("/api/v1/token-revoke", json(body)),
  machines: () => fetch("/api/v1/machines", json()),
  machineCode: (body) => fetch("/api/v1/machine-code", json(body)),
  machineRevoke: (body) => fetch("/api/v1/machine-revoke", json(body)),
  projects: () => fetch("/api/v1/projects", json()),
  held: (body) => fetch("/api/v1/held", json(body)),
  approve: (body) => fetch("/api/v1/approve", json(body)),
  decline: (body) => fetch("/api/v1/decline", json(body)),
  waiting: () => fetch("/api/v1/waiting-across", json()),
  launchRead: (body) => fetch("/api/v1/launch-read", json(body)),
  launch: (body) => fetch("/api/v1/session-launch", json(body)),
  accept: (body) => fetch("/api/v1/start-accept", json(body)),
  dismiss: (body) => fetch("/api/v1/start-dismiss", json(body)),
  confirm: (body) => fetch("/api/v1/start-confirm", json(body)),
  stop: (body) => fetch("/api/v1/session-stop", json(body)),
  startsSet: (body) => fetch("/api/v1/starts-set", json(body)),
  sessions: (body) => fetch("/api/v1/sessions", json(body)),
  online: () => fetch("/api/v1/machines-online", json()),
};
let launching = null;
byId("launch").hidden = true;
async function result(pending) {
  const response = await pending;
  if (response.status === 401) signedOut();
  const body = await response.json();
  if (!response.ok || body.error) throw new Error(body.error?.message ?? "The request failed.");
  return body.result;
}
function element(tag, text, parent) {
  const node = document.createElement(tag);
  node.textContent = text ?? "";
  parent.append(node);
  return node;
}
function action(task) {
  return async (event) => {
    event.preventDefault();
    byId("status").textContent = "";
    const control = event.currentTarget;
    control.disabled = true;
    try {
      await task();
    } catch (error) {
      byId("status").textContent = error.message;
    } finally {
      control.disabled = false;
    }
  };
}
function button(parent, label, task) {
  const node = element("button", label, parent);
  node.type = "button";
  node.addEventListener("click", action(task));
}
function decode(text) {
  const base64 = text.replace(/-/gu, "+").replace(/_/gu, "/");
  return Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
}
function encode(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_")
    .replace(/=+$/u, "");
}
function credentialJSON(credential) {
  const response = credential.response;
  const fields = {};
  for (const name of [
    "clientDataJSON",
    "attestationObject",
    "authenticatorData",
    "signature",
    "userHandle",
  ]) {
    if (name in response) fields[name] = response[name] === null ? null : encode(response[name]);
  }
  if (response.getTransports) fields.transports = response.getTransports();
  return {
    id: credential.id,
    rawId: encode(credential.rawId),
    type: credential.type,
    response: fields,
    clientExtensionResults: credential.getClientExtensionResults(),
    authenticatorAttachment: credential.authenticatorAttachment,
  };
}
async function register(setupCode) {
  const options = await result(api.registerOptions({ setupCode }));
  options.challenge = decode(options.challenge);
  options.user.id = decode(options.user.id);
  options.excludeCredentials = (options.excludeCredentials ?? []).map((entry) => ({
    ...entry,
    id: decode(entry.id),
  }));
  const credential = await navigator.credentials.create({ publicKey: options });
  if (!credential) throw new Error("No passkey was created.");
  await result(api.register({ setupCode, response: credentialJSON(credential) }));
  byId("setup-code").value = "";
  await refresh();
}
async function signIn() {
  const options = await result(api.signInOptions());
  options.challenge = decode(options.challenge);
  options.allowCredentials = (options.allowCredentials ?? []).map((entry) => ({
    ...entry,
    id: decode(entry.id),
  }));
  const credential = await navigator.credentials.get({ publicKey: options });
  if (!credential) throw new Error("No passkey was supplied.");
  await result(api.signIn({ response: credentialJSON(credential) }));
  await refresh();
}
function detail(parent, label, value) {
  if (value !== null && value !== undefined) element("p", `${label}: ${value}`, parent);
}
function draft(parent, item) {
  element("h4", item.title ?? item.name, parent);
  if (item.problem) {
    detail(parent, "Problem", item.problem);
    element("pre", item.text, parent);
    return;
  }
  detail(parent, "Kind", item.kind);
  detail(parent, "Statement", item.statement);
  detail(parent, "Introduction", item.intro);
  if (item.quote) {
    detail(parent, "Quote", item.quote.text);
    detail(parent, "Where", item.quote.where);
    detail(parent, "When", item.quote.when);
  }
}
function hold(parent, project, item) {
  const entry = element("article", "", parent);
  element("h3", `${item.kind} ${item.seq}`, entry);
  detail(entry, "By", item.by);
  detail(entry, "At", item.at);
  if (item.kind === "add") {
    for (const itemDraft of item.drafts) draft(entry, itemDraft);
  } else if (item.kind === "message") {
    for (const key of ["operation", "ref", "raises", "text", "where", "when"]) {
      detail(entry, key, item[key]);
    }
  }
  const controls = element("div", "", entry);
  button(controls, "Approve", async () => {
    const approved = await result(api.approve({ project, seq: item.seq }));
    const outcome = approved.kind === "add" ? approved.added : approved.written;
    element("p", `Published: ${outcome.ids.join(", ")}`, entry);
    controls.remove();
    await waiting();
  });
  const form = element("form", "", controls);
  const label = element("label", "Reason for declining ", form);
  const reason = element("input", "", label);
  reason.required = true;
  const decline = element("button", "Decline", form);
  decline.type = "submit";
  form.addEventListener(
    "submit",
    action(async () => {
      await result(api.decline({ project, seq: item.seq, reason: reason.value }));
      element("p", "Declined", entry);
      controls.remove();
      await waiting();
    }),
  );
}
async function waiting() {
  const list = byId("waiting");
  list.replaceChildren();
  let items;
  try {
    items = await result(api.waiting());
  } catch (error) {
    element("li", `The waiting list could not be read: ${error.message}`, list);
    return;
  }
  if (!items.length) element("li", "Nothing waits for you.", list);
  for (const item of items) {
    const entry = element("li", `${item.project}: ${item.kind}: ${item.question}`, list);
    if (item.about) detail(entry, "About", `${item.about.id} ${item.about.title ?? ""}`.trim());
    detail(entry, "Asked by", `${item.by} at ${item.at}`);
    if (item.options.length) detail(entry, "Options", item.options.join(", "));
    if (item.kind === "start") startControls(entry, item);
    if (item.kind === "started") {
      const answer = { project: item.project, item: item.item };
      button(entry, "Confirm", () => answered(api.confirm(answer)));
      button(entry, "Stop", async () => {
        await result(api.stop({ project: item.project, session: item.session }));
        await answered(api.confirm(answer));
      });
    }
  }
}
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
function startControls(entry, item) {
  const project = item.project;
  button(entry, "Read the brief", async () => {
    const read = await result(api.launchRead({ project, task: item.task.id }));
    element("pre", read.brief, entry);
    button(entry, "Launch", async () => {
      const answer = await result(api.accept({ project, item: item.item, seen: read.seen }));
      await waiting();
      await sessions();
      byId("status").textContent = launchedText(answer);
    });
  });
  button(entry, "Dismiss", () => answered(api.dismiss({ project, item: item.item })));
}
async function tokens() {
  const list = byId("tokens");
  list.replaceChildren();
  for (const token of await result(api.tokens())) {
    const item = element("li", `${token.project}: ${token.label} (${token.id})`, list);
    if (token.revoked) {
      detail(item, "Revoked", token.revoked);
    } else {
      button(item, "Revoke", async () => {
        await result(api.revoke({ id: token.id }));
        await tokens();
      });
    }
  }
}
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
function sessionLine(list, project, session) {
  const item = element(
    "li",
    `${project}: ${session.session}, ${session.agent} on ${session.task}, machine ${session.machine}, started by ${session.starter}, depth ${session.depth}`,
    list,
  );
  if (session.live)
    button(item, "Stop", async () => {
      await result(api.stop({ project, session: session.session }));
      await sessions();
    });
  else element("p", "Ended", item);
  detail(item, "The agent's own words on why it ended", session.endReason);
}
async function sessions() {
  const list = byId("sessions");
  list.replaceChildren();
  for (const project of await result(api.projects())) {
    const answer = await result(api.sessions({ project }));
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
}
function signedOut() {
  byId("secret").textContent = "";
  byId("code").textContent = "";
  byId("machines").replaceChildren();
  byId("person").textContent = "";
  byId("tokens").replaceChildren();
  byId("waiting").replaceChildren();
  byId("sessions").replaceChildren();
  byId("launch-brief").textContent = "";
  byId("launch").hidden = true;
  launching = null;
  byId("held").replaceChildren();
  byId("signed-in").hidden = true;
  byId("signing-in").hidden = false;
}
async function refresh() {
  byId("secret").textContent = "";
  byId("code").textContent = "";
  const me = await result(api.me());
  byId("signing-in").hidden = me.signedIn;
  byId("signed-in").hidden = !me.signedIn;
  byId("tokens").replaceChildren();
  byId("held").replaceChildren();
  if (!me.signedIn) return signedOut();
  byId("person").textContent = `Signed in as ${me.person}`;
  await waiting();
  await sessions();
  await tokens();
  await machines();
  for (const project of await result(api.projects())) {
    const section = element("section", "", byId("held"));
    element("h3", project, section);
    const held = await result(api.held({ project }));
    if (!held.length) element("p", "Nothing held for approval.", section);
    for (const item of held) hold(section, project, item);
  }
}
byId("register").addEventListener(
  "submit",
  action(() => register(byId("setup-code").value)),
);
byId("sign-in").addEventListener("click", action(signIn));
byId("add-passkey").addEventListener(
  "click",
  action(() => register(null)),
);
byId("sign-out").addEventListener(
  "click",
  action(async () => {
    await result(api.signOut());
    await refresh();
  }),
);
byId("issue-token").addEventListener(
  "submit",
  action(async () => {
    byId("secret").textContent = "";
    const issued = await result(
      api.issue({
        project: byId("project").value,
        label: byId("label").value,
        role: null,
      }),
    );
    byId("secret").textContent = issued.secret;
    await tokens();
  }),
);
byId("launch-form").addEventListener(
  "submit",
  action(async () => {
    byId("launch").hidden = true;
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
    byId("launch").hidden = true;
    byId("launch-brief").textContent = "";
    launching = null;
    await waiting();
    await sessions();
    byId("status").textContent = launchedText(answer);
  }),
);
byId("machine-code").addEventListener(
  "submit",
  action(async () => {
    byId("code").textContent = "";
    const issued = await result(api.machineCode({ label: byId("machine-label").value }));
    byId("code").textContent = `${issued.code} (until ${issued.expires})`;
    await machines();
  }),
);
refresh().catch((error) => {
  byId("status").textContent = error.message;
});
