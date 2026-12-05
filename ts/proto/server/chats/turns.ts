import { isBuildThread } from "../../shared/building.ts";
import { type PlanStep, stepsOfEvents } from "../../shared/planSteps.ts";
import { takenBackIn, visible } from "../../shared/takeback.ts";
import type { Noted } from "../debug/types.ts";
import type { Seeder } from "../seed/agent.ts";
import { wakesTurn } from "./buildNotes.ts";
import { waitingNote } from "./held.ts";
import { waitingPartsNote } from "./heldParts.ts";
import { startsTurn } from "./instead.ts";
import { type ChatLog, inThread, type TurnMark } from "./log.ts";
import { turnProgress } from "./progress.ts";
import { roadmapsNote } from "./roundNotes.ts";
import { threadNote } from "./runNotes.ts";
import { BUILT_IN, type Turn } from "./runner.ts";
import type { Said } from "./stream.ts";
import { sessionTools } from "./tools.ts";
import { credentials, turnCredential } from "./turnCredential.ts";
import { arrives, fromSeat, toBuilder } from "./turnKinds.ts";
import type { ChatEvent } from "./types.ts";

// How long a made-up session takes to answer.
const ANSWER_MS = 4000;
const TITLE_LENGTH = 70;
const FROM_CHAT = [
  "chat",
  "From the chat",
  "What the project chat wrote down from your answers.",
] as const;
const firstSentence = (text: string) =>
  (text.split(/(?<=[.!?])\s+/u)[0] ?? text).replaceAll("\n", " ").trim();

export type RunTurn = (
  project: string,
  input: readonly ChatEvent[],
  from: TurnMark | null,
  heard: (said: Said) => void,
  // What the turn is told beside its input: the records that wait after a check.
  note: string,
  // The plan whose own chat the turn is in; null in the project's chat.
  thread: string | null,
  // The step of the plan the turn is in; undefined in the project's chat and in a build's.
  step: PlanStep | undefined,
) => Promise<Turn>;
interface Deps {
  readonly seeders: ReadonlyMap<string, Seeder>;
  // Starts a real session for a turn; without it the session's turn is made up.
  readonly runTurn?: RunTurn | undefined;
  // Told that a real session's turn has ended, before the chat says how.
  readonly ended?: (log: ChatLog) => Promise<void>;
  // Told once a turn is over and the chat says how.
  readonly over?: (log: ChatLog) => void;
  // Told what a real session's turn starts with, everything it puts out, and how it failed.
  readonly traced?: ((project: string, entry: Noted) => void) | undefined;
}

// The session's turns in the project chats: which one runs, and how one starts and ends.
export function chatTurns(deps: Deps) {
  // The status line of the turn that runs in a project's chat.
  const working = new Map<string, string>();
  const progress = turnProgress();
  const begins = (project: string, status: string) => {
    working.set(project, status);
    progress.begin(project);
  };
  const ends = (project: string) => {
    working.delete(project);
    progress.end(project);
  };
  const madeUp = new Map<string, ReturnType<typeof setTimeout>>();
  const real = new Map<string, Turn>();
  const authorised = new Map<string, ReturnType<typeof turnCredential>>();
  // The chats whose running turn has given its reply.
  const spoke = new Set<string>();
  // The running turn's calls by the model's message they came in, and the messages a call of
  // which was refused.
  const messages = new Map<string, Map<string, string>>();
  const refused = new Map<string, Set<string>>();
  const messageOf = (project: string, use: unknown) =>
    typeof use === "string" ? messages.get(project)?.get(use) : undefined;
  // What the running turn of a chat was sent back for once already.
  const sent = new Map<string, Set<string>>();
  // Whether the running turn of a chat meets this for the first time; notes that it did.
  const first = (project: string, what: string) => {
    const before = sent.get(project) ?? new Set<string>();
    sent.set(project, before);
    return !before.has(what) && before.add(what) !== undefined;
  };
  const says = (log: ChatLog, text: string) => log.put({ kind: "message", by: "session", text });

  // What a real session's turn put out. A tool of its own that looks something up is a step of
  // the turn that runs, and a line of the chat that says what it looked up.
  const heard = (log: ChatLog, said: Said) => {
    deps.traced?.(log.project, said);
    if (said.kind === "result") return progress.closes(said.id, said.failed);
    if (said.kind !== "use") return;
    messages.get(log.key)?.set(said.id, said.message);
    if (!BUILT_IN.includes(said.name)) return;
    const how = said.name === "WebSearch" ? "web-search" : "web-page";
    const asked = said.input[how === "web-search" ? "query" : "url"];
    const text = typeof asked === "string" ? asked : "";
    progress.opens(log.key, said.id, how, text);
    log.put({ kind: "call", by: "session", tool: "look-up", how, text });
  };

  // A real session's turn: it is handed everything the person said and did since the last one.
  // What arrives while it runs starts the next turn once it has ended.
  const realTurn = async (log: ChatLog, run: RunTurn) => {
    if (authorised.has(log.key)) return;
    const credential = turnCredential(log.project, log.thread);
    authorised.set(log.key, credential);
    const current = () => authorised.get(log.key) === credential;
    const step =
      log.thread === null || isBuildThread(log.thread)
        ? undefined
        : stepsOfEvents(visible(log.events), log.thread).turn;
    // The conversation to continue is the last turn of the same step; where there is none, the
    // last turn, which the runner does not continue, and whose cursor says what the new one reads.
    const from =
      log.turns.findLast((mark) => step !== undefined && mark.step === step) ??
      log.turns.at(-1) ??
      null;
    const visibleSince = (index: number) => {
      const { hidden } = takenBackIn(log.events);
      return log.events.slice(index).filter((event) => !hidden.has(event.id));
    };
    const input = visibleSince(from?.upTo ?? 0).filter(
      (event) =>
        (event.by === "person" || fromSeat(event) || arrives(event)) &&
        !toBuilder(event) &&
        inThread(event, log.thread),
    );
    const upTo = log.events.length;
    const started = log.now();
    begins(log.key, "Working");
    spoke.delete(log.key);
    sent.delete(log.key);
    messages.set(log.key, new Map());
    refused.delete(log.key);
    let turn: Turn | undefined;
    let failed: string | null | undefined;
    try {
      turn = await credentials.run(credential, () =>
        run(
          log.project,
          input,
          from,
          (said) => {
            if (current()) heard(log, said);
          },
          log.thread === null
            ? waitingNote(log.events) + waitingPartsNote(log.events) + roadmapsNote(log)
            : threadNote(log, log.thread),
          log.thread,
          step,
        ),
      );
      if (!current()) {
        turn.stop();
        return;
      }
      const { instructions, prompt, resumed, rules } = turn;
      deps.traced?.(log.project, { kind: "turn", prompt, rules, resumed, instructions });
      log.turns.push({
        upTo,
        conversation: turn.conversation,
        rules,
        ...(step === undefined ? {} : { step }),
      });
      real.set(log.key, turn);
      failed = await turn.ended;
      if (!current()) return;
      real.delete(log.key);
      await deps.ended?.(log);
      if (!current()) return;
    } catch (error) {
      if (!current()) return;
      const reason = error instanceof Error ? error.message : String(error);
      deps.traced?.(log.project, { kind: "failed", text: reason });
      failed = undefined;
      says(
        log,
        turn
          ? "The session stopped unexpectedly. Send your message again."
          : "The session could not start. Send your message again.",
      );
    } finally {
      if (current()) {
        authorised.delete(log.key);
        real.delete(log.key);
        ends(log.key);
      }
    }
    if (turn === undefined || failed === undefined) {
      deps.over?.(log);
      return;
    }
    log.put({ kind: "call", by: "session", tool: "ran", ...turn.ran, started });
    if (failed !== null) deps.traced?.(log.project, { kind: "failed", text: failed });
    if (failed !== null)
      says(log, `The session did not reply: ${failed}\nSend your message again.`);
    // A turn that ended without its reply would leave the chat silent.
    else if (!spoke.has(log.key))
      says(log, "The session stopped without replying.\nSend your message again.");
    const waits =
      wakesTurn(log, upTo) ||
      visibleSince(upTo).some(
        (event) => (startsTurn(event) || arrives(event)) && inThread(event, log.thread),
      );
    if (waits) void realTurn(log, run);
    else deps.over?.(log);
  };
  // The session's made-up turn: it works for a moment, answers, and adds the first sentence of
  // what she wrote as a record in her words, to show how one forms.
  const madeUpTurn = (log: ChatLog, text: string) => {
    clearTimeout(madeUp.get(log.key));
    begins(log.key, "Reading your message");
    const turn = setTimeout(async () => {
      madeUp.delete(log.key);
      const seeder = deps.seeders.get(log.project);
      const said = firstSentence(text);
      let failed: string | null = seeder ? null : "this project is read-only in the prototype";
      if (seeder)
        await sessionTools(seeder, log)
          .add({
            area: FROM_CHAT,
            title: said.replace(/[.!?]+$/u, "").slice(0, TITLE_LENGTH),
            text: said,
            why: "Said in the project chat.",
            quote: said,
          })
          .catch((error: unknown) => {
            failed = error instanceof Error ? error.message : String(error);
          });
      says(
        log,
        failed === null
          ? "This is the prototype: a real session would answer here.\nTo show how a record forms, it added your first sentence as you said it."
          : `This is the prototype: a real session would answer here.\nIt could not add a record: ${failed}`,
      );
      ends(log.key);
    }, ANSWER_MS);
    madeUp.set(log.key, turn);
  };

  return {
    status: (project: string) => working.get(project),
    // How many turns run now.
    running: () => working.size,
    // What the turn that runs in a chat has done so far, and one call of it as a step.
    progress: progress.of,
    step: progress.step,
    // Starts the turn that answers what the person just wrote, given as text.
    start(log: ChatLog, text: string) {
      if (deps.runTurn && deps.seeders.has(log.project)) void realTurn(log, deps.runTurn);
      else madeUpTurn(log, text);
    },
    // Ends the turn that runs, and says whether one ran.
    halt(log: ChatLog) {
      const made = madeUp.get(log.key);
      const turn = real.get(log.key);
      const wasRunning = authorised.delete(log.key);
      clearTimeout(made);
      madeUp.delete(log.key);
      real.delete(log.key);
      turn?.stop();
      ends(log.key);
      return made !== undefined || wasRunning;
    },
    credentialRefusal(log: ChatLog, secret: unknown, tool: unknown): string | null {
      const credential = authorised.get(log.key);
      if (
        !credential ||
        !real.has(log.key) ||
        credential.project !== log.project ||
        credential.thread !== log.thread ||
        secret !== credential.secret
      )
        return "This call did not carry the credential of your current turn in this chat. Use the credential you were given for this turn with each call.";
      if (typeof tool !== "string" || !credential.tools.has(tool))
        return `\`${String(tool)}\` is not a tool of this turn. The tools of this turn are: ${[...credential.tools].join(", ")}.`;
      return null;
    },
    // Why a real session may not make a call now, or null where it may: a turn's reply ends it.
    refusal(project: string): string | null {
      if (!deps.runTurn) return null;
      if (!real.has(project))
        return "No turn of yours is running in this chat, so this call did nothing. Make no further calls.";
      if (spoke.has(project))
        return "Your reply ended this turn, so this call did nothing. Make no further calls; the next turn starts when the author writes.";
      return null;
    },
    replied(project: string) {
      spoke.add(project);
    },
    // Notes that a call was refused, and says whether one was in the model's message that this
    // call came in: the model made both before it read the refusal.
    refuses(project: string, use: unknown) {
      const message = messageOf(project, use);
      const before = refused.get(project) ?? new Set<string>();
      refused.set(project, before);
      if (message !== undefined) before.add(message);
    },
    besideRefused(project: string, use: unknown): boolean {
      const message = messageOf(project, use);
      return message !== undefined && refused.get(project)?.has(message) === true;
    },
    // Whether a real session's reply is sent back once before it is taken: true the first time
    // in a turn that made calls of its own, whose lines the page shows already.
    sendsBack(log: ChatLog): boolean {
      if (!deps.runTurn) return false;
      const made = log.events
        .slice(log.turns.at(-1)?.upTo)
        .some(
          (event) => event.by === "session" && event.kind === "call" && inThread(event, log.thread),
        );
      return made && first(log.key, "reply");
    },
    first,
    // Says what the running turn of a chat is doing; nothing where none runs.
    note(project: string, status: string) {
      if (working.has(project)) working.set(project, status);
    },
  };
}
