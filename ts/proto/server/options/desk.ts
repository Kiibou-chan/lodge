import { DEFAULT_OPTIONS, type KeptOptions } from "./keep.ts";

interface Deps {
  readonly kept: KeptOptions;
  readonly save: (options: KeptOptions) => Promise<void>;
}
const isOption = (name: unknown): name is keyof KeptOptions =>
  typeof name === "string" && name in DEFAULT_OPTIONS;

// The switches on how sessions work: reads them, and sets one. A change holds from a session's
// next turn.
export function optionDesk({ kept, save }: Deps) {
  let options = kept;
  return {
    on: (name: keyof KeptOptions) => options[name],
    async answer(operation: string, body: Record<string, unknown>): Promise<unknown> {
      if (operation === "options-read") return options;
      if (operation !== "option-set") return undefined;
      const { name, on } = body;
      if (!isOption(name) || typeof on !== "boolean")
        throw new Error("option-set needs the option's name and whether it is on");
      options = { ...options, [name]: on };
      await save(options);
      return options;
    },
  };
}
