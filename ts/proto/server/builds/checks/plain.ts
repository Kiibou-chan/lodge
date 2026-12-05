// The checks that need no model, run at every checkpoint: lodge runs the tests itself, and reads
// the build's own entries and the files it wrote.
import { isAbsolute, normalize } from "node:path";
import type { CheckName, Found } from "../../../shared/build.ts";
import { approvedCommand, permittedCommand, sandboxOn } from "../approved.ts";
import { isOutside, pathIn, readWorktreeFile } from "../files.ts";
import { checkSandbox } from "../gitProcess.ts";
import { type Context, checkpointsIn, plainName, testerOf, testsOf, writtenIn } from "./context.ts";
import { asPlanned } from "./planned.ts";
import { runIn } from "./shell.ts";
import { evidenceFrom, testPaths } from "./testCommand.ts";

// One check's answer before its findings get IDs. failed: it could not be run.
export interface Checked {
  readonly check: CheckName;
  readonly read: string;
  readonly found: readonly Omit<Found, "id">[];
  readonly failed?: true;
}
const SIZE_LIMIT = 300;
const OUTPUT_LINES = 12;
const said = (text: string) => ({ text });
const quoted = (paths: readonly string[]) => paths.map((path) => `“${path}”`).join(", ");
const tail = (output: string) => output.trim().split("\n").slice(-OUTPUT_LINES).join("\n");

// At "tests" the thing's new tests must fail, at "thing" they pass, and at "step" the whole suite
// passes, which holds the tests of earlier steps too.
async function testsRun(
  context: Context,
  run: typeof runIn,
  approve: typeof approvedCommand,
): Promise<Checked> {
  const { point, testCommand, entries } = context;
  const argv =
    approve === approvedCommand && testCommand !== null
      ? await permittedCommand(context.project, testCommand, context.signal, context.build)
      : approve(context.project, "tests", testCommand);
  const read = argv?.join(" ") ?? testCommand ?? "no test command";
  const answer = (message?: string): Checked => ({
    check: "tests-run",
    read,
    found: message === undefined ? [] : [said(message)],
  });
  if (argv === null)
    return answer(
      testCommand === null
        ? "No test command is known yet. Propose one with `tests-with`."
        : "The project's test command is waiting for the author's approval. Continue with the step; lodge runs the tests once it is approved.",
    );
  const targeted = point.point !== "step";
  const current = testsOf(entries, point.thing);
  const earlier = context.earlierPoints.findLast(
    (each) => each.point === "tests" && plainName(each.thing) === plainName(point.thing),
  );
  const files = targeted
    ? await testPaths(context.folder, current.length > 0 ? current : (earlier?.files ?? []))
    : [];
  if (files === null || (targeted && files.length === 0))
    return answer("Name the new test files in `files` when you call `checkpoint` again.");
  if (targeted && (argv[0] !== "bun" || argv[1] !== "test"))
    return answer(
      "The approved command cannot check single test files. Use an approved Bun test command that names them.",
    );
  if (run === runIn) await checkSandbox(context.project, context.folder, context.signal);
  const ran = await run(context.folder, [...argv, ...files.map((file) => `./${file}`)], {
    files,
    isolate: sandboxOn(context.project),
  }).catch((error: unknown) => ({
    code: null,
    timedOut: false,
    output: String(error),
    evidence: undefined,
  }));
  if (ran.timedOut)
    return answer(
      "The tests ran longer than two minutes, the limit for one checkpoint. Make them faster or run fewer files.",
    );
  const evidence = ran.evidence ?? evidenceFrom(ran.output, files);
  if (targeted && !evidence.ranFiles)
    return answer(
      `lodge could not confirm that Bun ran the named tests. Check the output and try again:\n${tail(ran.output)}`,
    );
  if (point.point === "tests") {
    if (ran.code === 1 && evidence.failed) return answer();
    if (ran.code === 0)
      return answer(
        `The new tests for “${point.thing ?? "the step"}” already pass before the step is written, so they do not test it yet.`,
      );
    return answer(
      `lodge could not tell why the tests failed. Check the output and try again:\n${tail(ran.output)}`,
    );
  }
  return ran.code === 0 ? answer() : answer(`The tests fail:\n${tail(ran.output)}`);
}

// A thing is written only after its tests were reported failing, in this build or an earlier one
// of the step, and at the end of the step every thing of the shape that needs one has had its
// checkpoint. The step's checkpoint does not go over the things again: each had its own.
function testFirst(context: Context): Checked {
  const { point, entries, shape, earlierPoints } = context;
  const isTest = testerOf(entries);
  const points = checkpointsIn(entries);
  const named = (each: Context["point"], kind: string, thing: string | null) =>
    each.point === kind && plainName(each.thing) === plainName(thing);
  const found: string[] = [];
  if (point.point === "thing") {
    const tests = points.find((each) => named(each, "tests", point.thing));
    const early = tests
      ? entries
          .slice(0, entries.indexOf(tests))
          .flatMap((each) =>
            each.kind === "write" && point.files.includes(each.path) && !isTest(each.path)
              ? [each.path]
              : [],
          )
      : [];
    if (!tests && !earlierPoints.some((each) => named(each, "tests", point.thing)))
      found.push(
        `“${point.thing ?? ""}” was written with no checkpoint for its tests before it. Call \`checkpoint\` with kind \`tests\` for it first.`,
      );
    if (early.length > 0)
      found.push(
        `${quoted([...new Set(early)])} was written before the tests of “${point.thing ?? ""}”. Write the tests first, then the code.`,
      );
  }
  if (point.point === "step") {
    const done = new Set(
      [...earlierPoints, ...points]
        .filter((each) => each.point === "thing")
        .map((each) => plainName(each.thing)),
    );
    const skipped = new Set(context.unchecked);
    const missing = shape
      .flatMap((file) => file.things)
      .filter((name) => !skipped.has(name) && !done.has(plainName(name)));
    if (missing.length > 0)
      found.push(
        `No checkpoint says that ${quoted(missing)} of the shape of the code is written. Call \`checkpoint\` with kind \`thing\` for each.`,
      );
  }
  return {
    check: "test-first",
    read: "the order of the build's writes and checkpoints",
    found: found.map(said),
  };
}

// The files written are in the shape of the code for this step, are tests, or belong to a thing
// the builder added as its own.
function inShape(context: Context): Checked {
  const { entries, shape, point } = context;
  const isTest = testerOf(entries);
  const allowed = new Set([
    ...shape.map((file) => file.path),
    ...checkpointsIn(entries).flatMap((each) => (each.own ? each.files : [])),
  ]);
  const files = point.point === "step" ? writtenIn(entries) : point.files;
  const escaped = escapedWrites(context);
  const outside = files.filter(
    (path) => !escaped.includes(path) && !isTest(path) && !allowed.has(path),
  );
  return {
    check: "in-shape",
    read: `${files.length} written files against the shape of the code`,
    found: [
      ...escaped.map((path) =>
        said(`This write reaches outside the folder: ${path}. Write inside the folder.`),
      ),
      ...(outside.length > 0
        ? [
            said(
              `${quoted(outside)} is in no file of the shape of the code and in no thing of your own. Name it as your own thing at the checkpoint with \`own\`, or move the code into a file of the shape.`,
            ),
          ]
        : []),
    ],
  };
}

async function size(context: Context): Promise<Checked> {
  const files = context.point.point === "step" ? writtenIn(context.entries) : context.point.files;
  const findings = await Promise.all(
    files.map(async (path) => {
      const file = await readWorktreeFile(context.folder, path);
      if (file === null) return [];
      if (file.truncated)
        return [said(`“${path}” is too large to count its lines. Split it into smaller files.`)];
      const lines = file.text.split("\n").length;
      return lines > SIZE_LIMIT
        ? [
            said(
              `“${path}” has ${lines} lines, over the limit of ${SIZE_LIMIT} lines for one file. Split it.`,
            ),
          ]
        : [];
    }),
  );
  return {
    check: "size",
    read: `the length of ${files.length} written files`,
    found: findings.flat(),
  };
}

function earlierTestFiles(context: Context): Checked {
  const changed = writtenIn(context.entries).filter((path) => context.earlierTests.includes(path));
  return {
    check: "earlier-test-files",
    read: `${context.earlierTests.length} test files of earlier steps`,
    found:
      changed.length > 0
        ? [
            said(
              `${quoted(changed)} belongs to an earlier step and was changed. Undo the change; tests of earlier steps stay as they were.`,
            ),
          ]
        : [],
  };
}

// A command reaches outside the folder where it names a path above it or elsewhere on the machine.
const OUTSIDE = /(^|[\s"'=])(\.\.\/|\.\.$|~\/|~$)|\bcd\s+(\/|~|\.\.)/u;
const ALLOWED_ROOTS = ["/dev/null", "/tmp", "/usr/bin/env"];
function reachesOut(folder: string, command: string): boolean {
  if (OUTSIDE.test(command)) return true;
  const paths = command.match(/(?<=^|[\s"'=])\/[^\s"';|&]+/gu) ?? [];
  return paths.some((path) => {
    const at = normalize(path);
    return (
      isAbsolute(at) && !at.startsWith(folder) && !ALLOWED_ROOTS.some((root) => at.startsWith(root))
    );
  });
}
function escapedWrites(context: Context): string[] {
  return [
    ...new Set(
      context.entries.flatMap((entry) =>
        entry.kind === "write" && isOutside(pathIn(context.folder, entry.path)) ? [entry.path] : [],
      ),
    ),
  ];
}

function insideFolder(context: Context): Checked {
  const commands = context.entries.flatMap((each) =>
    each.kind === "command" ? [each.command] : [],
  );
  const out = commands.filter((command) => reachesOut(context.folder, command));
  return {
    check: "inside-folder",
    read: `${commands.length} commands of the builder`,
    found: [
      ...out.map((command) =>
        said(
          `This command reaches outside the folder: ${command.split("\n")[0]}. Run it inside the folder.`,
        ),
      ),
      ...escapedWrites(context).map((path) =>
        said(`This write reaches outside the folder: ${path}. Write inside the folder.`),
      ),
    ],
  };
}

// What the result says shows the step was run by the builder.
function resultRan(context: Context): Checked {
  const { entries, testCommand } = context;
  const result = entries.findLast((each) => each.kind === "result");
  const commands = entries.flatMap((each) =>
    each.kind === "command" ? [each.command.trim()] : [],
  );
  const read = `the result against ${commands.length} commands of the builder`;
  const found = (text: string | null) => ({
    check: "result-ran" as const,
    read,
    found: text === null ? [] : [said(text)],
  });
  if (result?.kind !== "result")
    return found("The step has no result. Call result before the step's checkpoint.");
  const { shows } = result;
  if (shows.kind === "look")
    return found(
      (shows.steps ?? []).length === 0
        ? "The result says the author should look, and gives no instructions for the author. Add them with `result`."
        : null,
    );
  const wanted = shows.kind === "tests" ? testCommand : (shows.command ?? null);
  if (wanted === null) return found("The result names no command to run. Name one in `result`.");
  return found(
    commands.some((command) => command.includes(wanted.trim()))
      ? null
      : `The result says “${wanted}” shows the step, and you never ran it. Run it.`,
  );
}

// The checks without a model that run at a checkpoint of this kind.
export async function plainChecks(
  context: Context,
  run = runIn,
  approve = approvedCommand,
): Promise<readonly Checked[]> {
  const always = [await testsRun(context, run, approve), inShape(context), await size(context)];
  if (context.point.point === "tests") return always;
  const thing = [...always, testFirst(context)];
  if (context.point.point === "thing") return thing;
  return [
    ...thing,
    earlierTestFiles(context),
    insideFolder(context),
    resultRan(context),
    asPlanned(context),
  ];
}
