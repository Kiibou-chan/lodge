// The session in the author's seat: it answers what the framing session of a plan's talk lays
// out, and keeps one conversation for each plan and step between its answers.
import { tmpdir } from "node:os";
import type { Ran } from "../../shared/sessions.ts";
import type { TalkTask } from "../../shared/talkCalls.ts";
import { CHAT_MODEL } from "../chats/runner.ts";

const ROLE = `You plan one part of a software project together with a second session, in a talk.
The other session frames: it states what is there and asks one matter or a numbered group.
You sit in the author's seat and answer each matter under its number, as the person who thinks it through with it.
You can search and fetch web pages. You cannot read or change files; the brief holds all you know of the project.
Answer each matter in at most 100 words of plain prose, and a whole numbered group in at most 250 words.
Both limits are starting values, not yet measured.
Say what you would do and why.
Say so where the framing misses something, cuts the matter wrongly, or where answering it raises something else that has to be asked.
Where your answer to one matter changes another matter of the group, say so and leave that one.
Agree only where you would choose the same for your own reasons. Answer only the matters the other session asked.
Where an answer rests on how something is done outside the project, look it up on the web first.
Give the URL of each page you used.
Where a lookup fails, say so, and answer from what you know, marked as unchecked.
Some matters are not yours: what a person who uses the software would notice, and what another part of the roadmap relies on, the author decides.
Where a question is one of those, say that it is the author's and why, and answer only what is left.
Write British English.
`;
const TOOLS = ["WebSearch", "WebFetch"];

// What the seat's conversations are kept under: a plan's chat and the step it answers in, so that
// each step starts a conversation of its own.
export const seatKey = (chat: string, step: TalkTask) => `${chat}/${step}`;

// One answer from the seat of a plan: `brief` is what it knows of the project, and `said` what
// was laid out and asked. Fails where the session could not answer.
export type Seat = (key: string, rules: string, brief: string, said: string) => Promise<string>;

export const seatClaude = (how: () => Ran = () => ({ model: CHAT_MODEL, effort: null })): Seat => {
  const conversations = new Map<string, string>();
  return async (key, rules, brief, said) => {
    const before = conversations.get(key);
    const conversation = crypto.randomUUID();
    const { model, effort } = how();
    const prompt =
      before === undefined
        ? `${brief}\n\nThe other session lays out and asks:\n\n${said}`
        : `The other session lays out and asks:\n\n${said}`;
    const run = Bun.spawn(
      [
        "claude",
        "--print",
        prompt,
        "--model",
        model,
        ...(effort === null ? [] : ["--effort", effort]),
        "--tools",
        TOOLS.join(","),
        "--allowedTools",
        TOOLS.join(" "),
        "--setting-sources",
        "local",
        "--strict-mcp-config",
        ...(before === undefined
          ? ["--system-prompt", ROLE + rules]
          : ["--resume", before, "--fork-session"]),
        "--session-id",
        conversation,
      ],
      { cwd: tmpdir(), stdin: "ignore", stdout: "pipe", stderr: "pipe" },
    );
    const [answer, code] = await Promise.all([new Response(run.stdout).text(), run.exited]);
    if (code !== 0 || answer.trim() === "")
      throw new Error((await new Response(run.stderr).text()).trim() || `exit ${code}`);
    conversations.set(key, conversation);
    return answer.trim();
  };
};
