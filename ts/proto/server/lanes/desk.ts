// What runs now in one project or in all of them, as lanes over time, and what waits for the
// author by what it holds up.
import type { ChatEvent } from "../chats/types.ts";
import { holdsUpIn } from "./holdsUp.ts";
import { lanesOf, type Running } from "./lanes.ts";

type Body = Readonly<Record<string, unknown>>;
// What runs in a chat, as the chat's own read gives it.
interface Turning {
  readonly status: string;
  readonly turn?: { readonly since: string };
}
interface ChatNow {
  readonly state: string;
  readonly status: string;
  readonly turn?: { readonly since: string };
  readonly threads: Readonly<Record<string, Turning>>;
}
interface Deps {
  readonly projects: () => readonly string[];
  readonly events: (project: string) => readonly ChatEvent[];
  readonly chat: (project: string) => Promise<ChatNow>;
  readonly builds: (
    project: string,
  ) => Promise<{ readonly runs: readonly { readonly step: string; readonly status: string }[] }>;
}

export function laneDesk(deps: Deps) {
  const runningIn = async (project: string): Promise<Running> => {
    const [chat, builds] = await Promise.all([deps.chat(project), deps.builds(project)]);
    const own =
      chat.state === "working" && chat.turn
        ? [{ thread: null, since: chat.turn.since, status: chat.status }]
        : [];
    const threads = Object.entries(chat.threads).flatMap(([thread, now]) =>
      now.turn ? [{ thread, since: now.turn.since, status: now.status }] : [],
    );
    return { chats: [...own, ...threads], builds: builds.runs };
  };
  const projectsOf = (body: Body) =>
    typeof body["project"] === "string" ? [body["project"]] : deps.projects();
  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      switch (operation) {
        case "lanes-read":
          return Promise.all(
            projectsOf(body).map(async (project) =>
              lanesOf(project, deps.events(project), await runningIn(project)),
            ),
          ).then((lanes) => lanes.flat());
        case "waiting-holds":
          return Promise.resolve(
            projectsOf(body).flatMap((project) => holdsUpIn(project, deps.events(project))),
          );
        default:
          return undefined;
      }
    },
  };
}
