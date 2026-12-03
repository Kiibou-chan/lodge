import type { World } from "../world.ts";
import type { Draft } from "./drafts.ts";

type Body = Readonly<Record<string, unknown>>;
type Result = Record<string, unknown>;

async function ok(operation: string, response: Response | undefined): Promise<Result> {
  const body = (await response?.json()) as { result?: Result; error?: unknown } | undefined;
  if (!response?.ok || body?.result === undefined)
    throw new Error(`seed ${operation} failed: ${JSON.stringify(body)}`);
  return body.result;
}

// The calls a seed makes in one project: as an agent with the project's token, and as the person.
export async function seedProject(w: World, project: string) {
  const token = await w.createProject(project);
  const agent = (operation: string, body: Body = {}, secret = token) =>
    w.asAgent(operation, { project, ...body }, secret).then((r) => ok(operation, r));
  const firstId = (result: Result) => (result["ids"] as string[])[0] as string;
  return {
    w,
    project,
    agent,
    // The name of the signed-in person.
    who: w.person,
    // The ID of the first record the drafts add: the decision, when it is listed first.
    add: async (...drafts: readonly Draft[]) => firstId(await agent("add", { drafts })),
    ask: async (ref: string, by: string, text: string, raises = "question") =>
      firstId(await agent("ask", { ref, raises, by, text })),
    mint: async () => (await agent("mint", { prefix: "s" })) as unknown as string,
    // The `base` an edit draft of ref must carry.
    base: async (ref: string) =>
      /^base: (.*)$/mu.exec((await agent("draft", { ref })) as unknown as string)?.[1] ?? "",
    // A call as the signed-in person.
    person: (operation: string, body: Body = {}) =>
      w.asPerson(operation, { project, ...body }).then((r) => ok(operation, r)),
    confirm: (id: string, words: string) =>
      w
        .asPerson("confirm", { project, ids: [id], words, area: null })
        .then((r) => ok("confirm", r)),
  };
}
export type Seeder = Awaited<ReturnType<typeof seedProject>>;
