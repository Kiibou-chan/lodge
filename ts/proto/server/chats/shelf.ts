import type { Seeder } from "../seed/agent.ts";
import { type ChatLog, chatLog } from "./log.ts";
import { sessionTools } from "./tools.ts";

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

// A made-up project a day into its first chat: a seed swap for an allotment society. The chat is
// replayed call by call, as a session with lodge's tools would have made it: five headings,
// records, a doubt on one of them, a rename it proposes, and the parts it proposes as the
// project's roadmap.
export async function seedShelfChat(s: Seeder): Promise<ChatLog> {
  await s.person("workflow-adopt");
  const log = chatLog(s.project);
  const tools = sessionTools(s, log);
  const at = (hours: number) => log.backdate(ago(hours));
  const said = (text: string) => log.put({ kind: "message", by: "person", text });
  const purpose = ["purpose", "Purpose", "What the site is for and what it leaves alone."] as const;
  const members = ["members", "Members", "Who uses the site and how they get in."] as const;
  const listings = ["listings", "Listings", "What a member offers or asks for."] as const;

  at(22);
  tools.heading("What it is for");
  at(22);
  said(
    "The allotment society swaps seeds every spring out of a shoebox.\nI want a small site where members list what they have and ask for what they want.",
  );
  at(21.9);
  tools.say(
    "So the site replaces the list in the shoebox, not the handing over: seeds still change hands at the gate.\nI wrote the first down as you said it, and the second as my reading.",
  );
  await tools.add({
    area: purpose,
    title: "Members list seeds they have and ask for seeds they want",
    text: "A member lists the seeds they have to give, and asks for seeds they want.",
    why: "The society's swap runs from a shoebox once a year; a list that is open all year is the point of the site.",
    quote: "I want a small site where members list what they have and ask for what they want.",
  });
  await tools.add({
    area: purpose,
    title: "Seeds change hands in person",
    text: "The site arranges no post and no payment; members hand seeds over in person.",
    why: "Nothing she said asks for post, and the plots share one gate.",
  });

  at(21.5);
  tools.heading("Who uses it");
  at(21.5);
  said("Only members. About sixty plots, and most people there are not good with computers.");
  at(21.4);
  tools.say(
    "Then signing in should need no password to remember.\nI suggest a link sent by email, and recorded it as my choice, not as yours.",
  );
  await tools.add({
    area: members,
    title: "Only members of the society use the site",
    text: "Only members of the society can list, ask, or read.",
    why: "She named the members as the only users.",
    quote: "Only members.",
  });
  const link = await tools.add({
    area: members,
    title: "A member signs in with a link sent by email",
    text: "A member signs in with a link sent to their email address; there is no password.",
    why: "Most members are not at ease with computers, and a password is one more thing to lose.",
  });
  at(21.3);
  const doubt = "Several households share one email address between two plots.";
  const asked = await s.person("ask", {
    ref: link,
    raises: "doubt",
    by: s.w.person,
    text: doubt,
    where: "project chat",
  });
  const thread = (asked["ids"] as string[])[0] as string;
  log.put({ kind: "call", by: "person", tool: "ask", ref: link, thread, text: doubt });
  at(21.2);
  await tools.reply(
    link,
    thread,
    "Then a link can only name the address, not the member.\nEither one address may hold two plots, or the committee hands out a code per plot. Which is closer to how the society works?",
  );

  at(21);
  tools.heading("What a listing holds");
  at(21);
  said(
    "Variety, how many packets, and the year the seed was saved. Old seed is the usual disappointment.",
  );
  at(20.9);
  tools.say("Recorded. A listing shows the year first, since that is what disappoints.");
  await tools.add({
    area: listings,
    title: "A listing names the variety, the packets, and the year saved",
    text: "A listing names the variety, the number of packets, and the year the seed was saved.",
    why: "The year tells a member whether the seed is still worth sowing.",
    quote: "Variety, how many packets, and the year the seed was saved.",
  });
  await tools.add({
    area: listings,
    title: "A listing shows the year before the variety",
    text: "In a list, the year saved stands before the variety.",
    why: "She called old seed the usual disappointment, so the year is what a member checks first.",
  });
  // The one record she has not had on her screen.
  const unseen = log.events.at(-1);

  at(20.5);
  tools.heading("A name");
  at(20.5);
  tools.say(`The project is still called ${s.project}.\nYou called it the seed shelf twice.`);
  tools.propose(
    "project-rename",
    "Rename the project",
    `From ${s.project} to seed-shelf.`,
    "seed-shelf",
  );

  at(20);
  tools.heading("What comes first");
  at(20);
  said("I want to see the list of seeds on offer before anything is built.");
  at(19.9);
  tools.say(
    "Then the list is the first part, and its plan starts at a mock.\nI see three parts so far, in this order. The second can be planned without a mock, since a member only sees an email.",
  );
  const recorded = (title: string) =>
    log.events.flatMap((event) =>
      event.kind === "call" && event.tool === "add" && event.title.startsWith(title)
        ? [event.record]
        : [],
    );
  const list = tools.part({
    name: "The list of seeds on offer",
    text: "What a member sees first: every listing, the year saved before the variety.",
    mock: true,
    records: [...recorded("Members list seeds"), ...recorded("A listing")],
  });
  tools.part({
    name: "Signing in by email link",
    text: "A member gets in with a link sent by email, and nobody else does.",
    records: [...recorded("Only members"), ...recorded("A member signs in")],
  });
  const asking = tools.part({
    name: "Asking for seeds",
    text: "A member asks for a listing, and the two arrange the handing over themselves.",
    mock: true,
    records: recorded("Seeds change hands"),
  });
  tools.propose(
    "roadmap",
    "Set up the roadmap",
    "Three parts, the list first. Each gets its own plan when you start it.",
    "",
  );
  tools.todo("Ask the committee for the list of members' email addresses");
  tools.openPoint(
    "What happens to a listing once its packets are gone?",
    ["It disappears", "It stays, marked as gone"],
    "It stays, marked as gone",
    false,
    list.id,
  );
  tools.openPoint(
    "May people who are not members look at the listings?",
    ["Yes", "No"],
    undefined,
    false,
    list.id,
  );
  tools.openPoint(
    "What may a member do with a listing of their own?",
    ["Change it", "Withdraw it", "Mark packets as given"],
    undefined,
    true,
    list.id,
  );
  tools.openPoint(
    "How does a member learn that someone asked for their seeds?",
    ["By email", "On the site only"],
    undefined,
    false,
    asking.id,
  );
  log.backdate(null);
  for (const event of log.events) if (event.id !== unseen?.id) log.seen.add(event.id);
  return log;
}
