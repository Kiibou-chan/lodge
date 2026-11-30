import type { World } from "./world.ts";

const doc = (head: string, body: string) => `---\n${head}\n---\n\n${body}\n`;

async function ok(response: Response | undefined): Promise<Record<string, unknown>> {
  const body = (await response?.json()) as { result?: Record<string, unknown>; error?: unknown };
  if (!body?.result) throw new Error(`seed call failed: ${JSON.stringify(body?.error)}`);
  return body.result;
}
const firstId = (result: Record<string, unknown>) => (result["ids"] as string[])[0] as string;

// A studio's booking app: decisions, a session's questions, a relayed message, and a held draft.
async function seedKiln(w: World) {
  const project = "kiln";
  const token = await w.createProject(project);
  const agent = (operation: string, body: Record<string, unknown>, secret = token) =>
    w.asAgent(operation, { project, ...body }, secret).then(ok);
  const closing = firstId(
    await agent("add", {
      drafts: [
        [
          "closing.md",
          doc(
            "kind: decision\ntitle: Bookings close two hours before a firing\nscope: product\ndecided_by: coordinator",
            "Bookings close two hours before a firing.\n\n## Reasoning\n\nLoading the kiln takes about ninety minutes, and a late booking would delay the firing.",
          ),
        ],
      ],
    }),
  );
  await agent("ask", {
    ref: closing,
    raises: "question",
    by: "reviewer",
    text: "Does the two-hour rule hold for raku firings too?\nThey load in twenty minutes, so the rule would turn away bookings the studio could take.",
  });
  const holidays = firstId(
    await agent("ask", {
      ref: closing,
      raises: "question",
      by: "builder",
      text: "Which timetable applies on bank holidays?",
    }),
  );
  await agent("reply", {
    thread: holidays,
    by: w.person,
    text: "Bank holidays follow the Sunday timetable.",
    where: "chat",
    when: "2026-11-29 11:00",
  });
  const form = (await agent("task-new", { title: "Draw the booking form", assignee: w.person }))[
    "id"
  ] as string;
  const started = await agent("session-start", { task: form, agent: "claude-code" });
  const session = started["token"] as string;
  await agent(
    "session-ask",
    {
      by: "planner",
      text: "Which layout should the booking form use on a phone?",
      options: [
        "One column, steps on separate screens",
        "One column, one long screen",
        "Two columns",
      ],
    },
    session,
  );
  await agent(
    "session-ask",
    { by: "planner", text: "May the form ask for a phone number, or only for an email address?" },
    session,
  );
  await w.projects.storeFor(project, { kind: "agent", role: null, session: null }).hold({
    kind: "add",
    person: w.person,
    by: "agent",
    drafts: [
      [
        "waiting-list.md",
        doc(
          `kind: decision\ntitle: A full firing offers a waiting list\nscope: product\ndecided_by: ${w.person}\nquote:\n  text: If it is full, let them queue.\n  where: chat\n  when: "2026-11-28 16:20"`,
          "A full firing offers a waiting list.\n\n## Reasoning\n\nCancellations are common in the last two days.",
        ),
      ],
    ],
    attachments: [],
    importing: false,
    message: "A decision in her words, held until she approves it",
  });
}

// A second project, so that the list shows items across projects.
async function seedTidepool(w: World) {
  const project = "tidepool";
  const token = await w.createProject(project);
  const agent = (operation: string, body: Record<string, unknown>) =>
    w.asAgent(operation, { project, ...body }, token).then(ok);
  const units = firstId(
    await agent("add", {
      drafts: [
        [
          "units.md",
          doc(
            "kind: decision\ntitle: Depths are stored in metres\nscope: product\ndecided_by: coordinator",
            "Depths are stored in metres.\n\n## Reasoning\n\nThe survey sheets use metres throughout.",
          ),
        ],
      ],
    }),
  );
  await agent("ask", {
    ref: units,
    raises: "doubt",
    by: "builder",
    text: "Two imported sheets give depths in feet. Convert them on import, or refuse the sheets?",
  });
}

export async function seed(w: World): Promise<void> {
  await seedKiln(w);
  await seedTidepool(w);
}
