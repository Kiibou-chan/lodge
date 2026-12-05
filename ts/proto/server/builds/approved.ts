export type Permission = {
  readonly kind: "command" | "repository" | "sandbox";
  readonly text: string;
};
export type PermissionAnswer = "once" | "always" | "all" | "disable" | "keep";
// What a request is for: the step and run of a build, or the part whose merge asks.
export interface PermissionOrigin {
  readonly step?: string;
  readonly run?: string;
  readonly part?: string;
}
export type BuildPermission = Permission &
  PermissionOrigin & { readonly id: string; readonly at: string };
interface Policy {
  readonly all: (project: string) => boolean;
  readonly sandbox: (project: string) => boolean;
  readonly approved: (project: string, permission: Permission) => boolean;
  readonly save: (
    project: string,
    permission: Permission,
    answer: PermissionAnswer,
  ) => Promise<void>;
}

let policy: Policy | undefined;
export const useBuildPolicy = (settings: Policy) => {
  policy = settings;
};
const waiting = new Map<
  string,
  {
    project: string;
    permission: Permission;
    origin: PermissionOrigin;
    at: string;
    done: PromiseWithResolvers<void>;
  }
>();

export function buildPermissions(project: string): BuildPermission[] {
  return [...waiting].flatMap(([id, entry]) =>
    entry.project === project ? [{ id, at: entry.at, ...entry.origin, ...entry.permission }] : [],
  );
}

const alreadyAllowed = (project: string, permission: Permission) =>
  permission.kind === "sandbox"
    ? !sandboxOn(project)
    : Boolean(policy?.all(project) || policy?.approved(project, permission));

export function refreshBuildPermissions() {
  for (const { project, permission, done } of waiting.values())
    if (alreadyAllowed(project, permission)) done.resolve();
}

export async function answerPermission(project: string, id: string, answer: PermissionAnswer) {
  const entry = waiting.get(id);
  if (!entry || entry.project !== project)
    throw new Error("This request has changed. Reload the build and try again.");
  if (
    entry.permission.kind === "sandbox"
      ? answer !== "disable" && answer !== "keep"
      : !["once", "always", "all"].includes(answer)
  )
    throw new Error("The approval did not change. Choose one of the answers shown.");
  if (answer === "keep") {
    entry.done.reject(
      new Error(
        "The sandbox could not start, and you kept it on. Install Bubblewrap, or switch the sandbox off in Settings.",
      ),
    );
    return;
  }
  await policy?.save(project, entry.permission, answer);
  entry.done.resolve();
}

export async function requirePermission(
  project: string,
  permission: Permission,
  signal?: AbortSignal,
  origin: PermissionOrigin = {},
) {
  signal?.throwIfAborted();
  if (alreadyAllowed(project, permission)) return;
  const id = crypto.randomUUID();
  const done = Promise.withResolvers<void>();
  waiting.set(id, { project, permission, origin, at: new Date().toISOString(), done });
  const cancel = () => done.reject(signal?.reason);
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    await done.promise;
  } finally {
    signal?.removeEventListener("abort", cancel);
    waiting.delete(id);
  }
}

export const sandboxOn = (project: string) => policy?.sandbox(project) ?? true;
export const trustedRepository = (project: string, text: string) =>
  policy?.all(project) || policy?.approved(project, { kind: "repository", text }) || false;

const BUN_TEST = /^bun\s+test(?:\s+[\w./=:-]+)*$/u;
export function commandArgv(command: string) {
  const text = command.trim();
  return BUN_TEST.test(text) ? text.split(/\s+/u) : ["/bin/sh", "-c", text];
}

export function approvedCommand(
  project: string,
  _role: "tests" | "start" | "try",
  command?: string | null,
) {
  return command &&
    (policy?.all(project) || policy?.approved(project, { kind: "command", text: command }))
    ? commandArgv(command)
    : null;
}

export async function permittedCommand(
  project: string,
  command: string,
  signal?: AbortSignal,
  origin?: PermissionOrigin,
) {
  await requirePermission(project, { kind: "command", text: command }, signal, origin);
  return commandArgv(command);
}
