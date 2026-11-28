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
  reply: (body) => fetch("/api/v1/page-reply", json(body)),
};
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
  } else if (item.kind === "act") {
    for (const key of ["Act", "Person", "Task", "Words", "Where", "When", "Status"])
      detail(entry, key, item[key.toLowerCase()]);
    detail(entry, "Before", item.before === null ? null : JSON.stringify(item.before));
    detail(entry, "After", JSON.stringify(item.after));
    detail(entry, "No longer reversible", item.reversible);
  }
  const flagged = item.kind === "act" && item.state === "flagged";
  const controls = element("div", "", entry);
  button(controls, flagged ? "Confirm" : "Approve", async () => {
    const approved = await result(api.approve({ project, seq: item.seq }));
    if (approved.kind === "act") element("p", flagged ? "Confirmed" : "Approved", entry);
    else {
      const outcome = approved.kind === "add" ? approved.added : approved.written;
      element("p", `Published: ${outcome.ids.join(", ")}`, entry);
    }
    controls.remove();
    await waiting();
  });
  if (flagged && item.reversible) return;
  const form = element("form", "", controls);
  const label = element("label", `Reason for ${flagged ? "reversing" : "declining"} `, form);
  const reason = element("input", "", label);
  reason.required = true;
  const decline = element("button", flagged ? "Reverse" : "Decline", form);
  decline.type = "submit";
  form.addEventListener(
    "submit",
    action(async () => {
      await result(api.decline({ project, seq: item.seq, reason: reason.value }));
      element("p", flagged ? "Reversed" : "Declined", entry);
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
    if (item.kind === "started") startedControls(entry, item);
  }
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
function signedOut() {
  byId("secret").textContent = "";
  byId("code").textContent = "";
  byId("machines").replaceChildren();
  byId("person").textContent = "";
  byId("tokens").replaceChildren();
  byId("waiting").replaceChildren();
  sessionsSignedOut();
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
passkeyListeners();
sessionListeners();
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
