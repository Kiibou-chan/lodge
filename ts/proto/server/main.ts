import index from "../web/index.html";
import { markDesk } from "./marks.ts";
import { sampleDesk } from "./samples.ts";
import { seed } from "./seed/index.ts";
import { openWorld } from "./world.ts";
import { writingDesk } from "./writing/desk.ts";

const port = Number(process.env["PORT"] ?? 4600);
const origin = `http://localhost:${port}`;
const world = await openWorld(origin, "mira");
const marks = markDesk();
const seeded = await seed(world);
const samples = sampleDesk(seeded.tasks);
// The made-up projects have their agent text checked; the imported one was written before the rules.
const writing = writingDesk(seeded.writing.runs, new Set(["kiln", "tidepool"]));

async function api(operation: string, body: Record<string, unknown>): Promise<Response> {
  const sampled =
    samples.answer(operation, body) ??
    writing.answer(operation, body) ??
    marks.answer(operation, body);
  if (sampled !== undefined) return Response.json({ result: sampled });
  const response = (await world.asPerson(operation, body)) as Response;
  if (operation !== "waiting-across" || !response.ok) return response;
  const real = (await response.json()) as { result: { at: string; thread?: string }[] };
  // The server sends a thread's question as text; the seeded options ride along as data.
  const asked = real.result.map((item) => {
    const choice = seeded.writing.choices.get(item.thread ?? "");
    return choice ? { ...item, choice } : item;
  });
  const all = [...asked, ...samples.items()] as { at: string }[];
  all.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return Response.json({ result: all });
}

Bun.serve({
  port,
  hostname: "localhost",
  development: true,
  routes: {
    "/api/v1/:operation": {
      POST: async (request) =>
        api(request.params.operation, (await request.json()) as Record<string, unknown>),
    },
    "/*": index,
  },
});
console.log(`lodge prototype on ${origin}`);
