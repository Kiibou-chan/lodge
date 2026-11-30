import type { Action } from "../../../parts/useAction.ts";

export function ActionError({ action }: { readonly action: Action }) {
  return action.error ? (
    <p class="error" role="alert">
      {action.error}
    </p>
  ) : null;
}
