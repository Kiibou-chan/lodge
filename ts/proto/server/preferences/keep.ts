import { snapshot } from "../snapshot.ts";
import type { Preference } from "./types.ts";

// The working preferences kept between runs of the prototype, in one file.
const stored = snapshot<readonly Preference[]>("preferences.json", []);

export const preferenceKeep = {
  all: stored.read,
  save: stored.save,
};
