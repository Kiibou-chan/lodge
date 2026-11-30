import { call } from "./client.ts";

const WHERE = "lodge page";

export const replyIn = (project: string, thread: string, person: string, text: string) =>
  call("reply", { project, thread, by: person, text, where: WHERE });
export const askAbout = (project: string, ref: string, person: string, text: string) =>
  call("ask", { project, ref, raises: "question", by: person, text, where: WHERE });
