import { call } from "./client.ts";

// How sessions work that the person switches on or off (answered by the prototype's server).
export interface Options {
  // Whether a session keeps a list of what it still means to ask.
  readonly askList: boolean;
}

export const readOptions = () => call<Options>("options-read", {});
export const setOption = (name: keyof Options, on: boolean) =>
  call<Options>("option-set", { name, on });
