import { call } from "./client.ts";

const WHERE = "lodge page";

export const replyIn = (project: string, thread: string, person: string, text: string) =>
  call("reply", { project, thread, by: person, text, where: WHERE });
export const askAbout = (
  project: string,
  ref: string,
  person: string,
  text: string,
  raises: "question" | "doubt" = "question",
) => call("ask", { project, ref, raises, by: person, text, where: WHERE });
export const closeThread = (project: string, thread: string, person: string) =>
  call("close", { project, thread, by: person, text: null, where: WHERE });
