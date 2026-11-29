// The reason field is shared by Decline, Reverse, and Send back.
function reasonForm(parent, labelText, submitText, submit, fields = () => ({})) {
  const form = element("form", "", parent);
  const label = element("label", labelText, form);
  const reason = element("input", "", label);
  reason.required = true;
  element("button", submitText, form).type = "submit";
  form.addEventListener(
    "submit",
    action(() => submit(reason.value, fields())),
  );
  return form;
}
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
function goControls(entry, item) {
  detail(entry, "Basis", item.basis);
  const go = item.answers.find((a) => a.operation === "go");
  const back = item.answers.find((a) => a.operation === "back");
  if (go)
    button(entry, "Go", async () => {
      await result(fetch("/api/v1/go", json(go.fields)));
      await waiting();
    });
  if (!back) return;
  let target;
  const form = reasonForm(
    entry,
    "Reason for sending back ",
    "Send back",
    async (reason, fields) => {
      await result(fetch("/api/v1/back", json({ ...back.fields, ...fields, reason })));
      await waiting();
    },
    () => ({ target: target.value.trim() || null }),
  );
  target = element("input", "", element("label", "Target step ", form));
  target.required = back.needs.includes("target");
}
// biome-ignore lint/correctness/noUnusedVariables: page.js, joined after this part, calls it.
function flagLink(entry, item) {
  const link = element("a", "Read task", entry);
  link.href = `#${item.task.id}`;
  const shown = element("div", "", entry);
  link.addEventListener(
    "click",
    action(async () => {
      const read = await result(api.launchRead({ project: item.project, task: item.task.id }));
      shown.replaceChildren();
      element("pre", read.brief, shown);
    }),
  );
}
