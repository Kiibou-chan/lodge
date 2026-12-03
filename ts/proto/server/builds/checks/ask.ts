import type { Cost } from "../../../shared/build.ts";
import { type Asked, askClaude, askCommand } from "../../chats/asking.ts";

// The model the judges of a build ask, unless the prototype is started with another.
const JUDGE_MODEL = process.env["LODGE_PROTO_JUDGE"] ?? "sonnet";

// One question to a judge, answered with its text and what the answer cost.
export type JudgeAsk = (
  prompt: string,
) => Promise<{ readonly answer: string; readonly cost: Cost }>;

// The judges of builds: a command given in place of the model, the model beside real builders,
// or none.
export function judgeAsk(standIn: string | undefined, live: boolean): JudgeAsk | null {
  if (standIn) {
    const ask = askCommand(standIn.split(" "));
    return async (prompt) => ({ answer: await ask(prompt), cost: { tokens: null, dollars: null } });
  }
  if (!live) return null;
  const ran = { model: JUDGE_MODEL, effort: null };
  return async (prompt) => {
    let asked: Asked | null = null;
    const answer = await askClaude(
      (each) => {
        asked = each;
      },
      () => ran,
    )(prompt);
    const noted = asked as Asked | null;
    return {
      answer,
      cost: { tokens: noted?.tokens ?? null, dollars: noted?.dollars ?? null, ran },
    };
  };
}
