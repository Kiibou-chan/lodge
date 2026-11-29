import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { person, Role } from "#app";
import { hookSender, readTranscripts, run } from "#cli";
import { writeBytes } from "#git";
import { run as runHook } from "#hook";
import { version } from "../../package.json";
import { type TestClock, type TestServer, testServer } from "./server.ts";
export interface Result {
  readonly code: number;
  readonly out: string;
  readonly err: string;
}
interface Ran extends Result {
  readonly bytes: Uint8Array;
}
const cleanups: (() => void)[] = [];
// Removes every project's folder and stops its listener; each test file registers it with afterAll,
// since Bun runs a hook registered in a helper module only for the first file that imports it.
export function cleanupProjects(): void {
  for (const cleanup of cleanups.splice(0)) cleanup();
}
export class Project {
  constructor(
    readonly root: string,
    readonly url: string,
    private server: TestServer,
    private unreachable: boolean,
    private binary: string | undefined,
  ) {}
  async run(...argv: string[]): Promise<Result> {
    return this.runIn(this.root, ...argv);
  }
  async runAsPerson(...argv: string[]): Promise<Result> {
    const { code, out, err } = await this.execute(
      this.root,
      { LODGE_TOKEN: this.server.token },
      argv,
      this.server.fetchAsPerson,
    );
    return { code, out, err };
  }
  async member(name: string) {
    await this.server.options.projects.addMember("work", name, Role.OWNER, person("author"));
  }
  confirmMessage(seq: number) {
    return this.server.person("approve", { project: "work", seq });
  }
  async runIn(cwd: string, ...argv: string[]): Promise<Result> {
    const { code, out, err } = await this.execute(cwd, { LODGE_TOKEN: this.server.token }, argv);
    return { code, out, err };
  }
  async runWith(env: Readonly<Record<string, string>>, ...argv: string[]): Promise<Result> {
    const { code, out, err } = await this.execute(this.root, env, argv);
    return { code, out, err };
  }
  // Standard output as bytes, for a command that writes bytes there.
  async runBytes(...argv: string[]): Promise<Omit<Ran, "out">> {
    const { code, err, bytes } = await this.execute(
      this.root,
      { LODGE_TOKEN: this.server.token },
      argv,
    );
    return { code, err, bytes };
  }
  private async execute(
    cwd: string,
    env: Readonly<Record<string, string>>,
    argv: readonly string[],
    fetchAsPerson?: (request: Request) => Promise<Response>,
  ): Promise<Ran> {
    if (this.binary && !fetchAsPerson) {
      const child = Bun.spawn([this.binary, ...argv], {
        cwd,
        env: { PATH: process.env["PATH"], ...env },
        stdout: "pipe",
        stderr: "pipe",
      });
      const [code, bytes, err] = await Promise.all([
        child.exited,
        new Response(child.stdout).arrayBuffer().then((buffer) => new Uint8Array(buffer)),
        new Response(child.stderr).text(),
      ]);
      return { code, out: new TextDecoder().decode(bytes), err, bytes };
    }
    let out = "",
      err = "",
      bytes = new Uint8Array();
    const code = await run(argv, {
      cwd,
      env,
      fetch: this.unreachable
        ? async () => {
            throw new TypeError("Unable to connect");
          }
        : (fetchAsPerson ?? this.server.fetch),
      version,
      out: (text) => {
        out += text;
      },
      err: (text) => {
        err += text;
      },
      writeBytes: (path, written) => {
        if (path !== null) writeBytes(path, written);
        else bytes = new Uint8Array([...bytes, ...written]);
      },
    });
    return { code, out, err, bytes };
  }
  // The hook as main.ts wires it, its sends going to the in-process server unless fetch is given.
  async hook(
    event: Readonly<Record<string, unknown>>,
    env: Readonly<Record<string, string>>,
    options: {
      readonly fetch?: (request: Request) => Promise<Response>;
      readonly timeoutMs?: number;
    } = {},
  ): Promise<Result> {
    let out = "",
      err = "";
    const fetch = options.fetch ?? this.server.fetch;
    const reporting = {
      env,
      transcripts: (path: string) => readTranscripts(path, "/synthetic/home"),
      send: hookSender({ fetch, version, env, timeoutMs: options.timeoutMs }),
    };
    const name = String(event["hook_event_name"]).replace(
      /[A-Z]/gu,
      (letter, at: number) => `${at ? "-" : ""}${letter.toLowerCase()}`,
    );
    const code = await run(["hook", name], {
      cwd: this.root,
      env,
      fetch,
      version,
      out: (text) => {
        out += text;
      },
      err: (text) => {
        err += text;
      },
      hook: () =>
        runHook(
          async () => JSON.stringify(event),
          (text) => {
            out += text;
          },
          async () => null,
          (path) => path,
          this.root,
          reporting,
        ),
    });
    return { code, out, err };
  }
  projectToken(): string {
    return this.server.token;
  }
  serverFetch(request: Request): Promise<Response> {
    return this.server.fetch(request);
  }
  configure(text: string): void {
    writeFileSync(
      join(this.root, ".lodge.toml"),
      `[server]\nurl = "${this.url}"\nproject = "work"\n${text}`,
    );
  }
  draft(name: string, text: string): string {
    const path = join(this.root, "..", "drafts", name);
    mkdirSync(join(this.root, "..", "drafts"), { recursive: true });
    writeFileSync(path, text);
    return path;
  }
  stored(path: string) {
    return this.server.stored("work", path);
  }
  paths() {
    return this.server.paths("work");
  }
  handEdit(files: Readonly<Record<string, string>>) {
    return this.server.handEdit("work", files);
  }
  startSession(task: string, agent: string) {
    return this.server.startSession("work", task, agent);
  }
  task(id: string, title: string, inProject = "work") {
    return this.server.task(inProject, id, title);
  }
  approve(seq: number) {
    return this.server.approve("work", seq);
  }
  waitingAcross() {
    return this.server.waitingAcross();
  }
  standStill(): TestClock {
    this.server.clock.standStill();
    return this.server.clock;
  }
}
export async function project({ unreachable = false } = {}): Promise<Project> {
  const server = await testServer(),
    folder = mkdtempSync(join(tmpdir(), "lodge-e2e-")),
    root = join(folder, "work");
  mkdirSync(join(root, ".git"), { recursive: true });
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }));
  const binary = process.env["LODGE_E2E_BINARY"];
  let url = server.origin;
  if (binary) {
    const listener = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: server.fetch });
    url = `http://127.0.0.1:${listener.port}`;
    if (unreachable) listener.stop(true);
    else cleanups.push(() => listener.stop(true));
  }
  const p = new Project(root, url, server, unreachable, binary);
  p.configure("");
  return p;
}
