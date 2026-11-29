import { type Brief, briefStepsText } from "#app";
import type { Call } from "./client.ts";

// Read the brief through its existing access check and print its workflow sections once.
export async function showSteps(
  call: Call,
  id: string,
  out: (text: string) => void,
): Promise<void> {
  const brief = (await call("brief", { task: id })) as Brief;
  const text = briefStepsText(brief);
  if (text) out(`${text}\n`);
}
