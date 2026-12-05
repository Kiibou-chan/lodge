// The settings as the server runs with them: the store, what holds where no scope sets a key,
// and what a plan's own session is told of its areas and of suggesting.
import { timingFallback } from "../../shared/checkTiming.ts";
import type { Listed } from "../../shared/planCalls.ts";
import {
  effortKey,
  modelKey,
  SESSION_KINDS,
  type SessionKind,
  SUGGESTIONS_KEY,
  type SuggestionUse,
  WITHOUT_KEY,
} from "../../shared/sessions.ts";
import { BUILDER_MODEL } from "../builds/runner.ts";
import { CHECK_MODEL } from "../chats/asking.ts";
import { CHAT_MODEL } from "../chats/runner.ts";
import { areasNote } from "../questions/notes.ts";
import { settingDesk } from "./desk.ts";
import { settingKeep } from "./keep.ts";
import { suggestsNote } from "./suggests.ts";

// The models the prototype ran with before there were settings, and still runs with for all
// projects where nothing is set.
const MODEL_OF: Readonly<Record<SessionKind, string>> = {
  chat: CHAT_MODEL,
  planning: CHAT_MODEL,
  coordinator: CHAT_MODEL,
  building: BUILDER_MODEL,
  checks: CHECK_MODEL,
};
const fallback = (key: string) => {
  if (key === SUGGESTIONS_KEY) return "use";
  const timing = timingFallback(key);
  if (timing !== null) return timing;
  const kind = SESSION_KINDS.find((each) => key === modelKey(each) || key === effortKey(each));
  return kind !== undefined && key === modelKey(kind) ? MODEL_OF[kind] : null;
};

export async function sessionSettings(events: (project: string) => readonly Listed[]) {
  const settings = settingDesk({
    kept: await settingKeep.all(),
    save: settingKeep.save,
    events,
    fallback,
  });
  return {
    ...settings,
    // What a session in a plan's own chat is told beside its instructions.
    // Whether the build of a project runs without the author.
    without: (project: string) => settings.settingOf(WITHOUT_KEY, { project }).value === "on",
    planNote(project: string) {
      const use = settings.settingOf(SUGGESTIONS_KEY, { project }).value as SuggestionUse;
      return areasNote(settings.areasOf(project)) + suggestsNote(use);
    },
  };
}
