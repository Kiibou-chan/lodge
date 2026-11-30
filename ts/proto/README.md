# The browser prototype

Branch `claude/ui-mocking-proto-df737b`, not merged to `main`.
Built fast, without test-first, reviews, or a plan (the author, 2026-11-30: "directly produce a runnable interactive UI without the usual procedure").
Code quality still holds: "follow the code quality standards of maintainability and modularity" (the author, 2026-11-30).
Biome, `tsc`, the import rules, and knip stay green; the usual cycle rebuilds each slice later with this as its specification.

## Try it

```bash
cd ts && bun install && bun run proto
```

Then open `http://localhost:4600`.
The server keeps its data in memory, so a restart brings the seeded list back.
`bun run proto:check` runs Biome and `tsc` on the prototype alone.

## What runs

- `server/world.ts`: the real server (`handler` from `#api`) over a database in memory, with the synthetic person `mira` signed in, so no passkey is needed.
- `server/seed.ts`: two made-up projects, `kiln` and `tidepool`, written through the API as an agent would write them.
- `server/samples.ts`: waiting items of the kinds the seed cannot yet produce through the API, kept in memory and answering their own operations.
- `server/main.ts`: Bun's server; it bundles `web/` itself and passes `/api/v1/*` on.
- `web/`: the browser app, Preact with TypeScript, signals for shared state, wouter for the address, and lucide for icons.

Real through the API: questions on decisions, a session's questions with options, a relayed message flagged for the person, and a held draft.
Samples: a decision to confirm, a go, a flag, a start, and a started session.

## Layout of `web/`

| Folder | Holds |
|---|---|
| `api/` | The one `call` function, the wire types, and one function per operation |
| `state/` | Signals: the waiting list, the signed-in person, the look and scheme |
| `parts/` | Pieces any screen uses: button, text form, age, the action hook |
| `frame/` | Navigation, the list of places, the look switch |
| `screens/<place>/` | One folder per screen; `waiting/answers/` has one component per kind of answer |
| `styles/` | Layout by CSS variables only; `styles/looks/` has one file per look |

A look is a set of CSS variables selected by `data-look` and `data-scheme` on the root element, so a new look is one file and no screen changes.

## Steps

| Step | What | State |
|---|---|---|
| 1 | The frame and the waiting list, in three looks | built 2026-11-30, awaiting the author's look |
| 2 | Record pages (decision, entry, thread) and confirming | |
| 3 | The task page | |
| 4 | The project board by step | |
| 5 | Talking to a session in its thread, launching one | |
| 6 | The workflow view and changing it | |

## Step 1: what is there

- The frame: a rail of places at the left, a bar at the bottom below 761 pixels; Waiting carries the count.
- Places not built yet say what they will hold, their step, and the specification entries they follow.
- The waiting list beside the open item; at phone width one of the two, with a way back.
- Rows: kind, project, age, what is asked, and the task or record it is about.
- Filters by project and by kind, each shown once there is more than one to choose between.
- The open item: the question, its facts (task, step, record, asker, session), what a held item holds, and its answer.
- Answers by kind: options as buttons and a reply in her words; Confirm with her words; Approve and Decline, or Confirm and Reverse for a flagged item; Go and Send back; Read the task; Read the brief, Launch, and Dismiss; Confirm and Stop.
- After an answer the item at the same place opens.
- J and K or the arrows move through the list, Escape leaves the item, Ctrl+Enter sends a text field.
- The list is read again every ten seconds.
- Looks, switched live at the top right, each light and dark: Paper (serif, hairline rules), Console (dense, system and monospace type), and Soft (separate rounded cards).

Not there yet: live updates by server-sent events (s-w46592), a link from an item to its record or task (steps 2 and 3), Workflow and Settings in the phone's bar, and installing as an app (s-wrksm5).

## The author's reactions

None yet.
