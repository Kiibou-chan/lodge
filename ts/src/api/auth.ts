import { type Actor, agent } from "#app";
import { ApiError } from "./errors.ts";
import type { ApiOptions } from "./options.ts";
import { sessionActor } from "./session.ts";
import { hashSecret } from "./tokens.ts";

const projectTokens = new WeakMap<Actor, string>();
// The ID of the project token the agent actor authenticated with; null for any other actor.
export function projectTokenOf(actor: Actor): string | null {
  return projectTokens.get(actor) ?? null;
}
export async function authenticate(
  options: ApiOptions,
  request: Request,
  project: string | null,
): Promise<Actor> {
  const header = request.headers.get("Authorization");
  if (header === null) {
    if (!request.headers.has("Cookie"))
      throw new ApiError("unauthorised", "sign in, or send an agent token");
    return sessionActor(options, request);
  }
  const match = /^Bearer (\S+)$/u.exec(header);
  if (match?.[1]?.startsWith("lodgem_"))
    throw new ApiError(
      "unauthorised",
      "a machine token serves only the runner's link, not operations",
    );
  const token = match ? await options.accounts.tokenFor(hashSecret(match[1] ?? "")) : null;
  if (!token || token.revoked !== null)
    throw new ApiError("unauthorised", "the agent token is not known or was revoked");
  if (project !== null && token.project !== project)
    throw new ApiError("forbidden", `this agent token is for project ${token.project}`);
  const actor = agent(token.role, token.session);
  if (token.session === null) projectTokens.set(actor, token.id);
  return actor;
}
