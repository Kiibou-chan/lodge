import { type Actor, Role } from "#app";
import { type CoreSettings, encodeUtf8, suppliedLines } from "#core";
import type { Args } from "./args.ts";
import { ApiError } from "./errors.ts";
import type { ApiOptions, Runners } from "./options.ts";
import { machinePerson } from "./runners.ts";

const REPLY_LIMIT = 256 * 1024;

// The person's reply, from the page, in the thread of a live session placed on a machine of hers.
export async function pageReply(
  options: ApiOptions,
  runners: Runners,
  args: Args,
  project: string,
  settings: CoreSettings,
  actor: Extract<Actor, { readonly kind: "person" }>,
): Promise<{ readonly thread: string }> {
  const thread = args.string("thread");
  const placement = await runners.placements.ofThread(project, thread);
  // The project's people are its owners; another name in `by` is a role anyone may write as.
  if (
    placement === null ||
    (await options.projects.members(project)).get(actor.name) !== Role.OWNER ||
    (await machinePerson(options, placement.machine)) !== actor.name
  )
    throw new ApiError("not-found", `${thread} is not the thread of a live session of yours`);
  const text = suppliedLines(args.string("text")).join("\n");
  if (encodeUtf8(text).length > REPLY_LIMIT)
    throw new ApiError("usage", "a reply to a session holds at most 256 KiB");
  if (text.trim() === "") throw new ApiError("usage", "a reply to a session needs some text");
  await options
    .lodgeFor(project, settings, actor)
    .reply(thread, actor.name, text, { where: "lodge page" });
  return { thread };
}
