import { stepAbout } from "../../shared/stepAbout.ts";
import { SESSION_TOOLS } from "../chats/toolList.ts";

type Dispatch = (operation: string, body: Record<string, unknown>) => Promise<Response>;
type Trace = (
  project: string,
  thread: string | null,
  about: string,
  read: () => Promise<Response>,
) => Promise<Response>;

const sessionReads = new Set(SESSION_TOOLS.filter((tool) => tool.reads).map((tool) => tool.name));

export function traceOperation(
  operation: string,
  { trace: marker, ...all }: Record<string, unknown>,
  dispatch: Dispatch,
  trace: Trace,
): Promise<Response> {
  if (!sessionReads.has(operation)) return dispatch(operation, all);
  const legacy = marker === undefined && all["by"] === "session";
  if (marker !== "session" && !legacy) return dispatch(operation, all);
  const { thread, ...sent } = all;
  if (legacy) delete sent["by"];
  const about = stepAbout({ tool: operation, ...sent }).join(", ");
  return trace(
    String(sent["project"]),
    typeof thread === "string" ? thread : null,
    String(about),
    () => dispatch(operation, sent),
  );
}
