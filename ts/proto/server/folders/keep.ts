import { snapshot } from "../snapshot.ts";

// Where projects live on this computer, as the prototype keeps it between runs.
export interface KeptFolders {
  // The place new projects get their folders under; null until the person sets one.
  readonly home: string | null;
  // Each project's folder, by the project's name.
  readonly of: Readonly<Record<string, string>>;
  // The projects made before a place for new folders was set.
  readonly waiting: readonly string[];
}

const stored = snapshot<KeptFolders>("folders.json", { home: null, of: {}, waiting: [] });

export const folderKeep = {
  all: stored.read,
  save: stored.save,
};
