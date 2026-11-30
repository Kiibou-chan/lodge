import type { Seeder } from "./agent.ts";
import { area, decision, entry } from "./drafts.ts";

const create = (entry: string) => ({ entry, action: "create" });

// The studio's specification: three areas, their entries, and the decisions behind them.
// Returns the decision the waiting seed hangs its questions on.
export async function seedKilnRecords(s: Seeder): Promise<{ readonly closing: string }> {
  const [shelf, closes, ahead, firing, raku, signIn, cancel] = await Promise.all(
    Array.from({ length: 7 }, () => s.mint()),
  );
  const ids = { shelf, closes, ahead, firing, raku, signIn, cancel } as Record<string, string>;
  const id = (name: string) => ids[name] as string;

  const shelfSpace = await s.add(
    decision(
      {
        title: "The studio books shelf space, not time",
        changes: [create(id("shelf")), create(id("firing"))],
        quote: {
          text: "People do not book an hour, they book room in the kiln.",
          where: "chat",
          when: "2026-11-24 09:40",
        },
      },
      "A booking reserves shelf space in one firing; no time slot is booked.",
      "The kiln is shared by everything fired together, so the scarce thing is room on its shelves.\nA calendar of time slots was the first sketch and did not match how the studio works.",
    ),
    entry(
      id("firing"),
      "firings",
      "A firing has a kind, a loading time, and a shelf count",
      "A firing is one run of the kiln.\nIt has a kind (bisque, glaze, or raku), a loading time, and a number of shelves.",
    ),
    entry(
      id("shelf"),
      "bookings",
      "A booking reserves shelf space in one firing",
      "A member books shelf space in one named firing, in quarter shelves.\nNo time slot is booked.",
      { restsOn: [id("firing")] },
    ),
    area("firings", "Firings", "What a firing is and how its kinds differ.", [id("firing")]),
    area("bookings", "Bookings", "How a member reserves room in a firing.", [id("shelf")]),
  );
  await s.confirm(shelfSpace, "Yes, that is how the studio works.");

  const closing = await s.add(
    decision(
      { title: "Bookings close two hours before a firing", changes: [create(id("closes"))] },
      "Bookings close two hours before a firing.",
      "Loading the kiln takes about ninety minutes, and a late booking would delay the firing.",
    ),
    entry(
      id("closes"),
      "bookings",
      "Bookings close two hours before a firing",
      "Booking for a firing closes two hours before its loading time.",
      { restsOn: [id("shelf")] },
    ),
  );

  const threeWeeks = await s.add(
    decision(
      { title: "Members book up to three weeks ahead", changes: [create(id("ahead"))] },
      "Members book up to three weeks ahead.",
      "The firing timetable is fixed three weeks in advance.",
    ),
    entry(
      id("ahead"),
      "bookings",
      "Members book up to three weeks ahead",
      "A member can book a firing up to three weeks before its loading time.",
    ),
  );
  await s.confirm(threeWeeks, "Three weeks is fine.");
  await s.add(
    decision(
      {
        title: "Members book up to four weeks ahead",
        replaces: [threeWeeks],
        changes: [{ entry: id("ahead"), action: "edit" }],
      },
      "Members book up to four weeks ahead.",
      "The timetable is now published four weeks in advance, so the limit follows it.",
    ),
    entry(
      id("ahead"),
      "bookings",
      "Members book up to four weeks ahead",
      "A member can book a firing up to four weeks before its loading time.",
      { base: await s.base(id("ahead")) },
    ),
  );

  await s.add(
    decision(
      { title: "Raku firings load on the day", changes: [create(id("raku"))] },
      "A raku firing is loaded on the day, piece by piece.",
      "Raku pieces go into a hot kiln one at a time, so there is no loading session before it.",
    ),
    entry(
      id("raku"),
      "firings",
      "Raku firings load on the day",
      "A raku firing has no loading session; pieces go in one at a time on the day.",
      { restsOn: [id("firing")] },
    ),
  );
  await s.add(
    decision(
      { title: "Cancelling frees the shelf space at once", changes: [create(id("cancel"))] },
      "Cancelling a booking frees its shelf space at once.",
      "Cancellations are common in the last two days, and freed space is usually taken again.",
    ),
    entry(
      id("cancel"),
      "bookings",
      "Cancelling frees the shelf space at once",
      "A cancelled booking returns its quarter shelves to the firing immediately.",
      { restsOn: [id("shelf")] },
    ),
  );
  await s.add(
    decision(
      { title: "A member signs in with an email link", changes: [create(id("signIn"))] },
      "A member signs in with a link sent by email; there are no passwords.",
      "Members sign in a few times a year, and forgotten passwords were the old system's main support request.",
    ),
    entry(
      id("signIn"),
      "members",
      "A member signs in with an email link",
      "A member signs in by following a link sent to their email address.\nThe link works once, for fifteen minutes.",
    ),
    area("members", "Members", "Who can book, and how they are known.", [id("signIn")]),
  );
  await s.add(
    decision(
      { title: "Builders ask before adding a dependency", scope: "process" },
      "A builder asks in the task's thread before adding a dependency.",
      "Two builds added date libraries that did the same thing.",
    ),
  );
  return { closing };
}
