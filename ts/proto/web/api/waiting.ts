import { call } from "./client.ts";
import type {
  ConfirmItem,
  GoItem,
  Held,
  HeldItem,
  StartedItem,
  StartItem,
  ThreadItem,
  WaitingItem,
} from "./types.ts";

const WHERE = "lodge page";
const fieldsOf = (item: WaitingItem, operation: string) =>
  item.answers.find((answer) => answer.operation === operation)?.fields ?? {};

export const listWaiting = () => call<readonly WaitingItem[]>("waiting-across");
export const listHeld = (project: string) => call<readonly Held[]>("held", { project });

export const reply = (item: ThreadItem, person: string, text: string) =>
  call("reply", { project: item.project, thread: item.thread, by: person, text, where: WHERE });
export const confirmDecision = (item: ConfirmItem, words: string) =>
  call("confirm", { project: item.project, ids: [item.decision], words, area: null });
export const approve = (item: HeldItem) =>
  call("approve", { project: item.project, seq: item.held });
export const decline = (item: HeldItem, reason: string) =>
  call("decline", { project: item.project, seq: item.held, reason });
export const go = (item: GoItem) => call("go", fieldsOf(item, "go"));
export const sendBack = (item: GoItem, reason: string) =>
  call("back", { ...fieldsOf(item, "back"), reason, target: null });

export interface Brief {
  readonly seen: number;
  readonly brief: string;
}
export const readBrief = (project: string, task: string) =>
  call<Brief>("launch-read", { project, task });
export const launch = (item: StartItem, seen: number) =>
  call("start-accept", { project: item.project, item: item.item, seen });
export const dismissStart = (item: StartItem) =>
  call("start-dismiss", { project: item.project, item: item.item });
export const confirmStarted = (item: StartedItem) =>
  call("start-confirm", { project: item.project, item: item.item });
export const stopSession = (item: StartedItem) =>
  call("session-stop", { project: item.project, session: item.session });
