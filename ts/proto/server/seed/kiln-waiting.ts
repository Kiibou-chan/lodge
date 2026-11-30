import type { Seeder } from "./agent.ts";
import { decision } from "./drafts.ts";

// What waits in the studio's project: questions on a decision, a relayed message, a session's
// questions, and a held draft in the person's words.
export async function seedKilnWaiting(s: Seeder, closing: string): Promise<void> {
  const { w, project, agent } = s;
  await s.ask(
    closing,
    "reviewer",
    "Does the two-hour rule hold for raku firings too?\nThey load in twenty minutes, so the rule would turn away bookings the studio could take.",
  );
  const holidays = await s.ask(closing, "builder", "Which timetable applies on bank holidays?");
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
  const session = (await agent("session-start", { task: form, agent: "claude-code" }))[
    "token"
  ] as string;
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
      decision(
        {
          title: "A full firing offers a waiting list",
          by: w.person,
          quote: {
            text: "If it is full, let them queue.",
            where: "chat",
            when: "2026-11-28 16:20",
          },
        },
        "A full firing offers a waiting list.",
        "Cancellations are common in the last two days.",
      ),
    ],
    attachments: [],
    importing: false,
    message: "A decision in her words, held until she approves it",
  });
}
