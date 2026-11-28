import type { Timers } from "#core";
import type { FolderSettings } from "./config.ts";

// What `lodge runner` takes from its process: main builds it, tests fake it.
export interface RunnerIo {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly home: string;
  readonly fetch: typeof fetch;
  readonly version: string;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  readonly folderSettings: FolderSettings;
  readonly readCode: () => Promise<string>;
  readonly which: (name: string) => string | null;
  readonly isFolder: (path: string) => boolean;
  readonly timers: Timers;
}
