import { expect } from "bun:test";
import { person } from "#app";
import { frame, parseToRunner, type Start } from "#core";
import { linkPair } from "../core/link-pair.ts";
import { testServer } from "./server.ts";

export async function flowServer() {
  const w = await testServer(true, {
    async tip(repository, branch) {
      expect(repository).toBe("/synthetic/repository");
      expect(branch).toStartWith("lodge/k-");
      return "b".repeat(40);
    },
    async commitOn(repository, commit, branch, base, startTip) {
      expect([repository, commit, base, startTip]).toEqual([
        "/synthetic/repository",
        "a".repeat(40),
        "main",
        "b".repeat(40),
      ]);
      expect(branch).toStartWith("lodge/k-");
      return { outcome: "confirmed", reason: "task commit after start" };
    },
    async pushed(repository, remote, branch, commit) {
      expect([repository, remote, commit]).toEqual([
        "/synthetic/repository",
        "origin",
        "a".repeat(40),
      ]);
      expect(branch).toStartWith("lodge/k-");
      return { outcome: "confirmed", reason: "remote holds commit" };
    },
    async merged() {
      return { outcome: "unknown", reason: "not merged" };
    },
  });
  const workflow = w.options.workflow;
  const runners = w.options.runners;
  if (!workflow || !runners) throw new Error("missing workflow or runner stores");
  async function call(op: string, body: Record<string, unknown> = {}, token = w.token) {
    const response = await w.fetch(
      new Request(`${w.origin}/api/v1/${op}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ project: "work", ...body }),
      }),
    );
    const answer = JSON.parse(await response.text());
    expect(response.status, JSON.stringify(answer)).toBe(200);
    return answer.result;
  }
  const asPerson = (op: string, body: Record<string, unknown> = {}) =>
    w.person(op, { project: "work", ...body });
  const relay = (act: string, payload: Record<string, unknown> & { task?: string }) =>
    call("relay", {
      act,
      payload,
      person: "author",
      task: payload.task ?? null,
      words: "Please proceed.",
      where: "chat",
      when: null,
    });
  const upload = (
    task: string,
    kind: string,
    name: string,
    text = "Synthetic output.",
    token?: string,
  ) =>
    call("artefact-add", { task, kind, name, bytes: Buffer.from(text).toString("base64") }, token);
  const received: Start[] = [];
  const pair = linkPair();
  pair.a.join(
    runners.hub.attach(
      {
        id: "m-3m8qk2",
        person: "author",
        label: "desk",
        live: 0,
        agents: { "claude-code": "default" },
      },
      pair.a,
      async () => true,
    ),
  );
  pair.b.join({
    message(text) {
      const parsed = parseToRunner(text);
      if (parsed.kind !== "parsed") throw new Error(parsed.why);
      if (parsed.message.type !== "start") return;
      received.push(parsed.message);
      pair.b.send(
        frame({
          type: "started",
          session: parsed.message.session,
          mode: parsed.message.mode,
          cloud: null,
        }),
      );
    },
    closed() {},
  });
  pair.b.send(
    frame({
      type: "hello",
      version: "0.3.0",
      live: [],
      agents: { "claude-code": "default" },
      key: "a".repeat(64),
    }),
  );
  await new Promise<void>((resolve) => setImmediate(resolve));
  const launch = (task: string, step: string) =>
    runners.dispatch.launch(person("author"), {
      project: "work",
      task,
      step,
      agent: "claude-code",
      subject: null,
      seen: Number.MAX_SAFE_INTEGER,
    });
  async function launchStep(task: string, step: string) {
    const answer = await launch(task, step);
    expect(answer).toMatchObject({ kind: "started" });
    const started = received.at(-1);
    if (!started || started.task !== task || !started.token) throw new Error("no start frame");
    return started;
  }
  async function review(task: string, step: string, text: string, started?: Start) {
    const run = started ?? (await launchStep(task, step));
    if (!run.token) throw new Error("no session token");
    const added = await upload(task, "review", `${run.session}.md`, text, run.token);
    expect(added.review.uploader).toEqual({ run: run.session });
    await call("session-end", { session: run.session }, run.token);
    return added;
  }
  return {
    ...w,
    workflow,
    call,
    asPerson,
    relay,
    upload,
    received,
    launch,
    launchStep,
    review,
    position: (task: string) => workflow.positions.of("work", task),
    close: async () => {
      pair.b.close(1000, "finished");
      await w.database.close();
    },
  };
}
