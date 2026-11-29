import { oneLine, type ProcessSettings, type StoredWorkflow } from "#core";
import type { Call } from "./client.ts";
import { CliError } from "./errors.ts";
import { readExact } from "./files.ts";
import type { WorkflowCommand } from "./workflow-verbs.ts";

export async function runWorkflow(
  c: WorkflowCommand,
  call: Call,
  out: (text: string) => void,
  local: (name: string) => string,
): Promise<number> {
  if (c.verb === "show") {
    const stored = (await call("workflow-show", { kind: c.workflowKind })) as StoredWorkflow | null;
    out(stored ? `${stored.text.trimEnd()}\n` : "no workflow adopted; use lodge workflow adopt\n");
    return 0;
  }
  if (c.verb === "history") {
    const rows = (await call("workflow-history", {
      kind: c.workflowKind,
    })) as readonly StoredWorkflow[];
    out(
      rows.length
        ? rows
            .map(
              (r) => `version ${r.version} · by ${oneLine(r.by)} at ${r.at}\n${r.text.trimEnd()}\n`,
            )
            .join("\n")
        : "no workflow history\n",
    );
    return 0;
  }
  if (c.verb === "may-start") {
    const answer = (await call("may-start", {
      task: c.task,
      role: c.role,
      as: c.as,
      depth: c.depth,
    })) as { allowed: boolean; problems: readonly string[] };
    out(
      answer.allowed
        ? "may start\n"
        : `may not start\n${answer.problems.map((p) => `  ${oneLine(p)}\n`).join("")}`,
    );
    return answer.allowed ? 0 : 1;
  }
  let act: string, payload: Record<string, unknown>;
  if (c.verb === "settings") {
    payload = Object.fromEntries(
      (["repository", "remote", "base", "silentAfter"] as const)
        .filter((key) => c[key] !== null && c[key] !== undefined)
        .map((key) => [key, c[key]]),
    );
    if (!Object.keys(payload).length) {
      const s = (await call("workflow-settings", {})) as ProcessSettings;
      out(
        `repository: ${oneLine(s.repository ?? "not set")}\nremote: ${oneLine(s.remote)}\nbase: ${oneLine(s.base)}\nsilent after: ${s.silentAfter} minutes\n`,
      );
      return 0;
    }
    act = Object.keys(payload).some((key) => key !== "silentAfter")
      ? "repository-change"
      : "settings-change";
  } else {
    act = "workflow-change";
    payload = {
      adopt: c.verb === "adopt",
      map: Object.fromEntries(c.map.map((m) => m.split("="))),
    };
    if (c.file) payload["text"] = readExact(local(c.file), "not UTF-8 text");
  }
  const changes = [{ act, payload }];
  if (act === "repository-change" && "silentAfter" in payload) {
    changes[0] = {
      act,
      payload: Object.fromEntries(Object.entries(payload).filter(([key]) => key !== "silentAfter")),
    };
    changes.push({ act: "settings-change", payload: { silentAfter: payload["silentAfter"] } });
  }
  for (const change of changes) {
    const answer = (await call("relay", {
      ...change,
      person: c.by,
      task: null,
      words: c.words,
      where: "lodge workflow",
      when: null,
    })) as {
      readonly seq: number | null;
      readonly state: string | null;
      readonly problems: readonly string[];
    };
    if (answer.problems.length) throw new CliError(answer.problems.join("; "));
    out(
      answer.state === "open"
        ? `act ${answer.seq} waits for ${oneLine(c.by ?? "")} to approve\n`
        : `act ${answer.seq} applied and flagged for ${oneLine(c.by ?? "")}\n`,
    );
  }
  return 0;
}
