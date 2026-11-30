import type { Seeder } from "../seed/agent.ts";
import { area, decision, entry } from "../seed/drafts.ts";
import type { Chat, ChatItem } from "./types.ts";

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const AGENT = "claude-code";
// The role the session writes records and thread messages as.
const ROLE = "coordinator";
// A time as a record's quote names it.
const stamp = (hours: number) => ago(hours).slice(0, 16).replace("T", " ");

interface Note {
  readonly area: readonly [name: string, title: string, intro: string];
  readonly title: string;
  readonly text: string;
  readonly why: string;
  // Her words the record rests on; without them the session concluded it.
  readonly quote?: string;
}

// A made-up project a day into its first talk: a seed swap for an allotment society. The talk
// went through five topics and left records, a doubt on one of them, and two proposals.
export async function seedShelfChat(s: Seeder): Promise<Chat> {
  await s.person("workflow-adopt");
  const areas = new Set<string>();
  let count = 0;
  const items: ChatItem[] = [];
  const next = () => {
    count += 1;
    return `c-${String(count).padStart(3, "0")}`;
  };
  const topic = (hours: number, title: string) =>
    items.push({ kind: "topic", id: next(), at: ago(hours), title });
  const say = (hours: number, by: "session" | "person", text: string) =>
    items.push({ kind: "message", id: next(), at: ago(hours), by, text });
  const note = async (hours: number, seen: boolean, n: Note) => {
    const [name, title, intro] = n.area;
    const id = await s.mint();
    const first = !areas.has(name);
    areas.add(name);
    const record = await s.add(
      decision(
        {
          title: n.title,
          by: ROLE,
          changes: [{ entry: id, action: "create" }],
          ...(n.quote
            ? { quote: { text: n.quote, where: "project chat", when: stamp(hours) } }
            : {}),
        },
        n.text,
        n.why,
      ),
      entry(id, name, n.title, n.text),
      ...(first ? [area(name, title, intro, [id])] : []),
    );
    if (n.quote) await s.confirm(record, n.quote);
    items.push({
      kind: "record",
      id: next(),
      at: ago(hours),
      record,
      area: title,
      basis: n.quote ? "said" : "inferred",
      seen,
    });
    return record;
  };
  const purpose = ["purpose", "Purpose", "What the site is for and what it leaves alone."] as const;
  const members = ["members", "Members", "Who uses the site and how they get in."] as const;
  const listings = ["listings", "Listings", "What a member offers or asks for."] as const;

  topic(22, "What it is for");
  say(
    22,
    "person",
    "The allotment society swaps seeds every spring out of a shoebox.\nI want a small site where members list what they have and ask for what they want.",
  );
  say(
    21.9,
    "session",
    "So the site replaces the list in the shoebox, not the handing over: seeds still change hands at the gate.\nI wrote the first down as you said it, and the second as my reading.",
  );
  await note(21.9, true, {
    area: purpose,
    title: "Members list seeds they have and ask for seeds they want",
    text: "A member lists the seeds they have to give, and asks for seeds they want.",
    why: "The society's swap runs from a shoebox once a year; a list that is open all year is the point of the site.",
    quote: "I want a small site where members list what they have and ask for what they want.",
  });
  await note(21.9, true, {
    area: purpose,
    title: "Seeds change hands in person",
    text: "The site arranges no post and no payment; members hand seeds over in person.",
    why: "Nothing she said asks for post, and the plots share one gate.",
  });

  topic(21.5, "Who uses it");
  say(
    21.5,
    "person",
    "Only members. About sixty plots, and most people there are not good with computers.",
  );
  say(
    21.4,
    "session",
    "Then signing in should need no password to remember.\nI suggest a link sent by email, and recorded it as my choice, not as yours.",
  );
  await note(21.4, true, {
    area: members,
    title: "Only members of the society use the site",
    text: "Only members of the society can list, ask, or read.",
    why: "She named the members as the only users.",
    quote: "Only members.",
  });
  const link = await note(21.4, true, {
    area: members,
    title: "A member signs in with a link sent by email",
    text: "A member signs in with a link sent to their email address; there is no password.",
    why: "Most members are not at ease with computers, and a password is one more thing to lose.",
  });
  const asked = await s.person("ask", {
    ref: link,
    raises: "doubt",
    by: s.w.person,
    text: "Several households share one email address between two plots.",
    where: "project chat",
  });
  await s.agent("reply", {
    thread: (asked["ids"] as string[])[0],
    by: ROLE,
    text: "Then a link can only name the address, not the member.\nEither one address may hold two plots, or the committee hands out a code per plot. Which is closer to how the society works?",
  });

  topic(21, "What a listing holds");
  say(
    21,
    "person",
    "Variety, how many packets, and the year the seed was saved. Old seed is the usual disappointment.",
  );
  say(20.9, "session", "Recorded. A listing shows the year first, since that is what disappoints.");
  await note(20.9, true, {
    area: listings,
    title: "A listing names the variety, the packets, and the year saved",
    text: "A listing names the variety, the number of packets, and the year the seed was saved.",
    why: "The year tells a member whether the seed is still worth sowing.",
    quote: "Variety, how many packets, and the year the seed was saved.",
  });
  await note(20.9, false, {
    area: listings,
    title: "A listing shows the year before the variety",
    text: "In a list, the year saved stands before the variety.",
    why: "She called old seed the usual disappointment, so the year is what a member checks first.",
  });

  topic(20.5, "A name");
  say(
    20.5,
    "session",
    `The project is still called ${s.project}.\nYou called it the seed shelf twice.`,
  );
  items.push({
    kind: "action",
    id: next(),
    at: ago(20.5),
    act: "rename",
    title: "Rename the project",
    text: `From ${s.project} to seed-shelf.`,
    value: "seed-shelf",
    state: "asks",
    made: null,
  });

  topic(20, "What comes first");
  say(20, "person", "I want to see the list of seeds on offer before anything is built.");
  say(
    19.9,
    "session",
    "Then the first work is a plan, and a plan starts at its mock.\nI would draw the list at phone width first, since members will open it at the plot.",
  );
  items.push({
    kind: "action",
    id: next(),
    at: ago(19.9),
    act: "plan",
    title: "Create a plan",
    text: "The list of seeds on offer. It starts at its mock step, and nothing is built before your go.",
    value: "The list of seeds on offer",
    state: "asks",
    made: null,
  });

  return {
    project: s.project,
    agent: AGENT,
    state: "asks",
    status: "Two proposals wait for you",
    items,
    open: [
      "What happens to a listing once its packets are gone",
      "Whether people who are not members may look",
    ],
  };
}
