// Two made-up check runs: a decision that came out clean after two redrafts, and a question that
// kept one finding. The seed publishes each run's final text.
import { STARTING_RULES } from "./rules.ts";
import type { Choice, Finding, Run } from "./types.ts";

function finding(rule: string, phrase: string, problem: string, fix: string): Finding {
  const name = STARTING_RULES.find((each) => each.id === rule)?.name ?? rule;
  return { rule, name, phrase, problem, fix };
}
const UNCHANGED = "Record IDs, numbers, and quoted words are the same as in the first draft.";

const STATEMENT = [
  "A member can move a booking to another firing.",
  "The move frees the shelf space in the first firing at once.",
].join("\n");
const REASONING = [
  "Moving is offered in place of cancelling and booking again.",
  "31 of the 40 cancellations in October were followed by a new booking within a day (the bookings table, counted by status and member).",
].join("\n");

export const MOVED = {
  title: "A member can move a booking to another firing",
  statement: STATEMENT,
  reasoning: REASONING,
  run: {
    rounds: [
      {
        text: [
          "Members can now shift their booking over to a different firing — it frees up the old slot right away.",
          "",
          "As discussed, this is the cheapest way to deal with the cancellation problem; most people who cancel just rebook anyway.",
        ].join("\n"),
        findings: [
          finding(
            "house",
            "firing — it",
            "An em-dash joins two statements.",
            "Write two sentences.",
          ),
          finding(
            "referent",
            "it frees up",
            '"It" can be the member, the booking, or the move.',
            'Name it: "The move frees".',
          ),
          finding(
            "terms",
            "the old slot",
            'The entries say "shelf space", and no time slot is booked.',
            'Write "the shelf space in the first firing".',
          ),
          finding(
            "alone",
            "As discussed, this",
            "The reader of this decision has not seen the discussion.",
            "Say here what the decision rests on.",
          ),
          finding(
            "handle",
            "most people who cancel just rebook anyway",
            "A claim about the bookings with nothing to check it against.",
            "Give the count and where it comes from.",
          ),
        ],
      },
      {
        text: [
          STATEMENT,
          "",
          "Moving is offered in place of cancelling and booking again; 31 of the 40 cancellations in October were followed by a new booking within a day (the bookings table, counted by status and member).",
        ].join("\n"),
        findings: [
          finding(
            "semicolons",
            "again; 31 of",
            "A semicolon joins two independent statements.",
            "Write two sentences, each on its own line.",
          ),
        ],
      },
    ],
    final: `${STATEMENT}\n\n${REASONING}`,
    left: [],
    kept: [
      "One statement was added, as a finding asked: the count of cancellations in October.",
      "No statement was dropped.",
      "There were no record IDs or quoted words to keep.",
    ],
  } satisfies Run,
};

// The builder's question on the decision above; `closing` is the decision on when bookings close.
export function movedQuestion(closing: string): {
  readonly text: string;
  readonly run: Run;
  readonly choice: Choice;
} {
  const options = [
    { label: "No", text: "A move into a firing follows the same closing rule as a new booking." },
    { label: "Yes", text: "A move is allowed while the firing has free shelf space." },
  ];
  const head = [
    "May a member move a booking into a firing after its bookings have closed?",
    "",
    `- A: ${options[0]?.label}. ${options[0]?.text}`,
    `- B: ${options[1]?.label}. ${options[1]?.text}`,
    "",
  ];
  const reason = (source: string) =>
    `The closing rule exists because loading the kiln takes about ninety minutes${source}, and a move into a firing adds a piece to load exactly as a new booking for that firing does.`;
  const because = (source: string) => `Recommendation: A.\n${reason(source)}`;
  const text = [...head, because(` (${closing})`)].join("\n");
  const long = finding(
    "length",
    "The closing rule exists because … for that firing does.",
    "The sentence is 33 words, and the rule allows 30.",
    "Split it after the source.",
  );
  return {
    text,
    choice: { options, recommended: 0, reason: reason(` (${closing})`) },
    run: {
      rounds: [
        {
          text: "Great progress on the move feature! Quick question before I continue: I have been looking at how moves interact with closing and I think there might be an edge case, so should a move still be allowed once the two-hour window has shut, or do we block it?",
          findings: [
            finding(
              "filler",
              "Great progress on the move feature! Quick question before I continue:",
              "An opener that tells the reader nothing.",
              "Cut it.",
            ),
            finding(
              "question",
              "so should a move still be allowed",
              "The question is the last clause of a long sentence, with no options and no recommendation.",
              "Put the question first, then the options, then a recommendation.",
            ),
            finding(
              "terms",
              "the two-hour window has shut",
              `${closing} says that bookings close two hours before a firing.`,
              'Write "after its bookings have closed".',
            ),
            finding(
              "referent",
              "do we block it",
              '"It" can be the move or the firing.',
              "Name the move.",
            ),
          ],
        },
        {
          text: [...head, because("")].join("\n"),
          findings: [
            finding(
              "handle",
              "loading the kiln takes about ninety minutes",
              "The figure is given without its source.",
              `Name the decision it comes from, ${closing}.`,
            ),
            long,
          ],
        },
      ],
      final: text,
      left: [long],
      kept: [UNCHANGED, "No statement was added or dropped."],
    },
  };
}
