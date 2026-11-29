import type { Declaration } from "./args.ts";
import { ARTEFACTS, type ArtefactCommand } from "./grammar-artefacts.ts";
import { BRIEF } from "./grammar-brief.ts";
import { RECORDS } from "./grammar-records.ts";
import { SESSIONS, type SessionCommand } from "./grammar-sessions.ts";
import { TASKS, type TaskCommand } from "./grammar-tasks.ts";
import { THREADS } from "./grammar-threads.ts";
import { HELD, type HeldCommand } from "./held-verbs.ts";
import type { VerbGroup } from "./verbs.ts";
import { WORKFLOW, type WorkflowCommand } from "./workflow-verbs.ts";
export const TOP_HELP =
  "usage: lodge [-h] [--version] COMMAND ...\n\nDecisions and specification entries for agent-built software.\n\noptions:\n  -h, --help  show this help message and exit\n  --version   show program's version number and exit\n\ncommands:\n  COMMAND\n    init      create the empty store in this repository\n    id        print a new ID for a decision (d) or a specification entry (s)\n    search    find records by words, ID, or code; one level-1 block each\n    show      show one record; reasoning and provenance only when asked for\n    draft     print the file of an entry to edit and add; area:<name> for an\n              area; a decision is immutable, so change it with a new decision\n              that replaces or narrows it\n    add       add draft files: new records, edits, areas\n    check     run the checks; --gate compares with the published state\n    spec      print the readable specification: areas by rank, entries after\n              what they rest on\n    waiting   list what waits: for an agent, then for the author\n    guide     print the guide for agents\n    hook      answer a Claude Code hook event: post-tool-use, stop, or\n              session-end; settings prints the block that installs them\n    threads   list the open threads: doubts and questions on records\n    thread    show one thread with its messages\n    ask       open a thread on a record or work item: a doubt or a question\n    reply     add a message to an open thread\n    close     close a thread, with a closing message\n    brief     print a task's brief, the text a session reads first\n    task      tasks of the project: go, back, usage, flags, check, new, show,\n              list, assign, step, built-from, done, reopen\n    session   agent sessions on a task: start, steps, status, heartbeat,\n              usage, end, show, list, ask, messages\n    artefact  artefacts of tasks: add, list, show, get\n    held      acts relayed in a person's name: counts\n    workflow  workflow documents, settings, and start rules\n\nAgents: start with `lodge guide`.\n";
export const DECLARATIONS: Readonly<Record<string, Declaration>> = {
  ...RECORDS,
  hook: {
    usage: "usage: lodge hook [-h] {post-tool-use,stop,session-end,settings}\n",
    help: "usage: lodge hook [-h] {post-tool-use,stop,session-end,settings}\n\nanswer a Claude Code hook event, or print the settings that install the hooks\n\npositional arguments:\n  {post-tool-use,stop,session-end,settings}\n\noptions:\n  -h, --help            show this help message and exit\n\nthe hooks report to the server LODGE_SERVER names, set beside LODGE_SESSION and\nLODGE_TOKEN; without it, to the server named in the .lodge.toml of the\nrepository at CLAUDE_PROJECT_DIR; with neither, they send nothing\n",
    actions: [
      {
        name: "event",
        options: [],
        metavar: "event",
        nargs: null,
        required: true,
        choices: ["post-tool-use", "stop", "session-end", "settings"],
        default: null,
      },
    ],
  },
  ...THREADS,
  ...BRIEF,
};
export const GROUPS: Readonly<
  Record<
    string,
    VerbGroup<TaskCommand | SessionCommand | ArtefactCommand | HeldCommand | WorkflowCommand>
  >
> = {
  task: TASKS,
  session: SESSIONS,
  artefact: ARTEFACTS,
  held: HELD,
  workflow: WORKFLOW,
};
