// A matter a plan's session meets that the project's chat settles, such as a part the roadmap
// lacks or a change to another part's contract, as calls: the plan's session passes it on, the
// project's session takes it up and passes its answer back. Each stands in both chats.
export type PassCall =
  // In the plan's chat: its session passed a matter on. `needs` says what the plan needs back.
  | { readonly tool: "pass-on"; readonly of: string; readonly text: string; readonly needs: string }
  // In the project's chat: the matter as it arrived, `matter` the ID of the call that passed it on.
  | {
      readonly tool: "passed-on";
      readonly of: string;
      readonly matter: string;
      readonly text: string;
      readonly needs: string;
    }
  // In the project's chat: its session said what became of the matter.
  | { readonly tool: "pass-back"; readonly matter: string; readonly text: string }
  // In the plan's chat: the answer as it arrived.
  | {
      readonly tool: "passed-back";
      readonly of: string;
      readonly matter: string;
      readonly text: string;
    };

// The calls that arrive in a chat from another chat's session, and start a turn of its own.
export const ARRIVES: readonly string[] = ["passed-on", "passed-back"];
