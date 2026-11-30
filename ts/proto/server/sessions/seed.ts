import type { SampleSessions } from "../seed/index.ts";
import type { DeskSession, Message } from "./types.ts";

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const says = (hours: number, text: string, options?: readonly string[]): Message => ({
  by: "session",
  text,
  at: ago(hours),
  ...(options ? { options } : {}),
});
const she = (hours: number, text: string): Message => ({ by: "person", text, at: ago(hours) });

// The made-up sessions the place starts with: one that asks, one at work, a project chat, one
// that started without the person, and one that ended.
export function initialSessions(ids: SampleSessions): DeskSession[] {
  return [
    {
      id: ids.form.id,
      project: "kiln",
      task: { id: ids.form.task, title: "Draw the booking form", step: "build" },
      agent: "claude-code",
      machine: "workbench",
      started: ago(5),
      ended: null,
      state: "asks",
      status: "Waiting for two answers on the layout",
      steps: [
        { text: "Read the mock and the plan", state: "done" },
        { text: "Sketch the form at phone width", state: "done" },
        { text: "Build the form", state: "doing" },
        { text: "Test with a full firing", state: "todo" },
      ],
      messages: [
        says(
          4.6,
          "I have read the mock and the plan.\nThe sketch is in `form-sketch.md`: the firing first, then the shelves, then the name.",
        ),
        says(
          4,
          "Two things I cannot settle from the plan:\n\n1. Which layout should the booking form use on a phone?\n2. May the form ask for a phone number, or only for an email address?",
          ["One column, steps on separate screens", "One column, one long screen", "Two columns"],
        ),
      ],
    },
    {
      id: "r-st0re1",
      project: "kiln",
      task: { id: ids.store, title: "Store bookings", step: "fix" },
      agent: "codex",
      machine: "workbench",
      started: ago(1.5),
      ended: null,
      state: "working",
      status: "Adding a unique key on member and firing",
      steps: [
        { text: "Read the review", state: "done" },
        { text: "Write a test that books twice in one second", state: "done" },
        { text: "Refuse the second booking", state: "doing" },
        { text: "Add the index the review asks for", state: "todo" },
      ],
      messages: [
        says(
          1.4,
          "The review has one important finding: a booking made twice in a second is stored twice.\nI start with a test that shows it.",
        ),
        she(1.2, "Keep the second request's answer friendly, the member did nothing wrong."),
        says(
          1.1,
          "Understood.\nThe second request will answer with the booking that already exists, not with an error.",
        ),
      ],
    },
    {
      id: "r-chat01",
      project: "kiln",
      task: null,
      agent: "claude-code",
      machine: "workbench",
      started: ago(26),
      ended: null,
      state: "idle",
      status: "Idle",
      steps: [],
      messages: [
        she(26, "What is still open before members can book a firing from their phone?"),
        says(
          25.9,
          `Three things, in the order they block:\n\n1. **The booking form** (${ids.form.task}) waits for your answers on the layout.\n2. **Storing bookings** (${ids.store}) is in its fix round after the review found a double booking.\n3. **The confirmation email** has nobody assigned and no session.\n\nThe plan (${ids.booking}) moves on once all three are done.`,
        ),
        she(25.5, "And the waiting list for full firings?"),
        says(
          25.4,
          "It is a plan of its own and still at its mock.\nNothing in the booking plan depends on it.",
        ),
      ],
    },
    {
      id: "r-sample",
      project: "tidepool",
      task: { id: ids.exported, title: "Export of survey sheets", step: "build" },
      agent: "codex",
      machine: "boathouse",
      started: ago(1),
      ended: null,
      state: "working",
      status: "Reading last season's sheets",
      steps: [
        { text: "Read the sheets", state: "doing" },
        { text: "Write the spreadsheet", state: "todo" },
      ],
      messages: [
        says(0.9, "Started by lodge on the build step.\nI read the season's sheets first."),
      ],
    },
    {
      id: "r-plan01",
      project: "kiln",
      task: { id: ids.booking, title: "Online booking for firings", step: "plan" },
      agent: "claude-code",
      machine: "workbench",
      started: ago(50),
      ended: { at: ago(48), why: "It said it was done: the plan is uploaded." },
      state: "idle",
      status: "Ended",
      steps: [
        { text: "Read the mock", state: "done" },
        { text: "Write the plan", state: "done" },
      ],
      messages: [
        says(
          49,
          "The plan has three tasks: the form, storing bookings, and the confirmation email.",
        ),
        she(48.5, "Good. Upload it."),
        says(48, "Uploaded as `plan.md`."),
      ],
    },
  ];
}
