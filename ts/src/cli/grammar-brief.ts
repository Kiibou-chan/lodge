import type { Declaration } from "./args.ts";

const SUMMARY = "print a task's brief, the text a session reads first";
export const BRIEF: Readonly<Record<string, Declaration>> = {
  brief: {
    usage: "usage: lodge brief [-h] TASK\n",
    help: `usage: lodge brief [-h] TASK\n\n${SUMMARY}\n\npositional arguments:\n  TASK        the task's ID, k- and six characters\n\noptions:\n  -h, --help  show this help message and exit\n`,
    actions: [
      {
        name: "task",
        options: [],
        metavar: "TASK",
        nargs: null,
        required: true,
        choices: null,
        default: null,
      },
    ],
  },
};
