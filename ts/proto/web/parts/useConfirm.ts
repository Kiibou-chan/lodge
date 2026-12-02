import { confirmRecord } from "../api/records.ts";
import { answered } from "../state/waiting.ts";
import { useAction } from "./useAction.ts";

// Confirming a record as the person's own, with the words that are kept for it.
export function useConfirm(project: string, id: string, onDone: () => void) {
  const action = useAction("The record was not confirmed");
  const confirm = async (words: string) => {
    await answered(confirmRecord(project, id, words));
    onDone();
  };
  return { action, confirm };
}
