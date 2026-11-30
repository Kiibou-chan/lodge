import type { Seeder } from "./agent.ts";
import { decision } from "./drafts.ts";

export interface SeededSession {
  readonly task: string;
  readonly id: string;
  readonly token: string;
}
const MOCK = "<h1>Book shelf space</h1>\n<p>Firing, quarter shelves, your name.</p>\n";
const PLAN =
  "# Online booking\n\n1. Draw the booking form.\n2. Store bookings.\n3. Send the confirmation email.\n";
const REVIEW =
  "## Important\n\n- A booking made twice in a second is stored twice.\n\n## Minor\n\n- The table has no index on the firing.\n";

// The moves a seed makes on tasks: new tasks, sessions, uploads, and the person's go and send-back.
const id = (result: Record<string, unknown>) => result["id"] as string;

function taskCalls(s: Seeder) {
  const { agent, person, w } = s;
  return {
    plan: async (title: string, text: string) =>
      id(await agent("task-new", { title, text, kind: "plan", assignee: w.person })),
    child: async (parent: string, title: string, text: string, assignee: string | null) =>
      id(await agent("task-new", { title, text, parent, assignee })),
    async session(task: string): Promise<SeededSession> {
      const started = await agent("session-start", { task, agent: "claude-code" });
      const run = started["session"] as { readonly id: string };
      return { task, id: run.id, token: started["token"] as string };
    },
    upload: (task: string, name: string, kind: string, text: string, secret?: string) =>
      agent(
        "artefact-add",
        {
          task,
          name,
          kind,
          mediaType: name.endsWith(".html") ? "text/html" : "text/markdown",
          bytes: Buffer.from(text).toString("base64"),
        },
        secret,
      ),
    report: (run: SeededSession, operation: string, fields: Record<string, unknown>) =>
      agent(operation, { session: run.id, ...fields }, run.token),
    go: (task: string) => person("go", { task }),
    // Sent back to the step its own step names for a failure.
    back: (task: string, reason: string) => person("back", { task, target: null, reason }),
  };
}

// The studio's tasks under the default workflow: a plan in its build step with three child tasks
// at different steps, a second plan whose mock waits for the person's go, and the two tasks the
// sample waiting items are about.
// Returns the live session on the booking form.
export async function seedKilnTasks(s: Seeder): Promise<{
  readonly form: SeededSession;
  // Tasks the sample waiting items are about.
  readonly price: string;
  readonly remind: string;
  // Tasks the sample sessions work on.
  readonly store: string;
  readonly booking: string;
}> {
  const t = taskCalls(s);
  await s.person("workflow-adopt");

  const booking = await t.plan(
    "Online booking for firings",
    "Members book shelf space in a firing from their phone.",
  );
  await t.upload(booking, "booking-mock.html", "mock", MOCK);
  await t.go(booking);
  const planner = await t.session(booking);
  await t.upload(booking, "plan.md", "plan", PLAN, planner.token);
  await t.report(planner, "session-end", { claudeSession: null });
  await t.go(booking);
  for (const name of ["plan-review-1.md", "plan-review-2.md"])
    await t.upload(booking, name, "review", "No findings.\n");
  await t.go(booking);

  const formTask = await t.child(
    booking,
    "Draw the booking form",
    "One form: the firing, the shelf space in quarters, and who books.",
    s.w.person,
  );
  const form = await t.session(formTask);
  await t.report(form, "session-status", { status: "Waiting for two answers on the layout" });
  await t.report(form, "session-steps", {
    steps: [
      { text: "Read the mock and the plan", state: "done" },
      { text: "Sketch the form at phone width", state: "done" },
      { text: "Build the form", state: "doing" },
      { text: "Test with a full firing", state: "todo" },
    ],
  });
  await t.upload(
    formTask,
    "form-sketch.md",
    "other",
    "# Form sketch\n\nFiring, then shelves, then name.\n",
    form.token,
  );

  const store = await t.child(
    booking,
    "Store bookings",
    "A table of bookings, each for one firing and a number of quarter shelves.",
    s.w.person,
  );
  const builder = await t.session(store);
  await t.upload(
    store,
    "report.md",
    "report",
    "# Report\n\nThe table and its two queries are built.\n",
    builder.token,
  );
  await t.report(builder, "session-end", { claudeSession: null });
  await t.go(store);
  await t.upload(store, "review.md", "review", REVIEW);
  await t.back(store, "A double booking must not be stored twice.");
  await s.add(
    decision(
      { title: "A booking is stored per firing, not per shelf", workItem: store },
      "One row holds a booking's firing and its number of quarter shelves.",
      "A row per quarter shelf made the count of free space a join over four times the rows.",
    ),
  );

  await t.child(
    booking,
    "Send the confirmation email",
    "An email to the member once the booking is stored.",
    null,
  );

  const queue = await t.plan(
    "Waiting list for full firings",
    "A member queues for a full firing and is offered space when someone cancels.",
  );
  await t.upload(
    queue,
    "waiting-list-mock.html",
    "mock",
    "<h1>This firing is full</h1>\n<p>Join the waiting list.</p>\n",
  );

  const remind = await t.plan("Reminder emails", "An email a day before a booked firing.");
  await t.upload(
    remind,
    "reminder-mock.html",
    "mock",
    "<p>Your firing loads tomorrow at nine.</p>\n",
  );
  await t.go(remind);
  const price = id(
    await s.agent("task-new", {
      title: "Price list import",
      text: "Read the studio's price sheet into the booking prices.",
      assignee: s.w.person,
    }),
  );
  return { form, price, remind, store, booking };
}
