import type { Listed } from "../../shared/planCalls.ts";

export function listedCall<T extends { readonly tool: string }>(
  id: string,
  call: T,
  by: Listed["by"] = "session",
): T & Listed {
  return { ...call, id, by, kind: "call", at: "2026-01-01" };
}
