import { call } from "./client.ts";

// How sessions work that the person switches on or off (answered by the prototype's server).
export interface Options {
  // Whether a session keeps a list of what it still means to ask.
  readonly askList: boolean;
  // Whether a chat shows what the models did for it: the debug view.
  readonly debug: boolean;
}

export const readOptions = () => call<Options>("options-read", {});
export const setOption = (name: keyof Options, on: boolean) =>
  call<Options>("option-set", { name, on });
