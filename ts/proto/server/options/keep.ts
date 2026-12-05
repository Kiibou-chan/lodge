import { snapshot } from "../snapshot.ts";

// How sessions work that the person switches on or off, as the prototype keeps it between runs.
export interface KeptOptions {
  // Whether a session keeps a list of what it still means to ask.
  readonly askList: boolean;
  // Whether a chat shows what the models did for it: the debug view.
  readonly debug: boolean;
}
export const DEFAULT_OPTIONS: KeptOptions = { askList: true, debug: false };

const stored = snapshot<KeptOptions>("options.json", DEFAULT_OPTIONS);

export const optionKeep = {
  async all(): Promise<KeptOptions> {
    return { ...DEFAULT_OPTIONS, ...(await stored.read()) };
  },
  save: stored.save,
};
