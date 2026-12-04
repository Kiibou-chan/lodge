import type { Talk } from "../../../shared/talk.ts";
import { count } from "../../parts/count.ts";

interface Props {
  readonly talk: Talk;
  readonly seat: "agent" | "author";
}
// The talk itself, exchange by exchange: what the planning session laid out and asked, who
// answered and what, and what the check beside the answer found. The last one stands open.
export function TalkExchanges({ talk, seat }: Props) {
  if (talk.exchanges.length === 0) return null;
  return (
    <>
      <h3>
        The talk <span class="count">{count(talk.exchanges.length, "exchange")}</span>
      </h3>
      <ol class="talk-exchanges">
        {talk.exchanges.map((each, at) => (
          <li key={each.id}>
            <details open={at === talk.exchanges.length - 1}>
              <summary>
                Exchange {at + 1}
                {each.findings.length > 0 && (
                  <span class="tag">{count(each.findings.length, "check finding")}</span>
                )}
              </summary>
              <div class="talk-turn" data-by="session">
                <p class="label">The planning session</p>
                <p class="talk-text">{each.say}</p>
              </div>
              {each.answer === null ? (
                <p class="meta">
                  {talk.done
                    ? "No answer was needed."
                    : seat === "agent"
                      ? "The session in your seat is answering."
                      : "This waits for your answer in the chat."}
                </p>
              ) : (
                <div class="talk-turn" data-by={each.by ?? undefined}>
                  <p class="label">{each.by === "author" ? "You" : "The session in your seat"}</p>
                  <p class="talk-text">{each.answer}</p>
                </div>
              )}
              {each.findings.length > 0 && (
                <div class="talk-turn" data-by="check">
                  <p class="label">The check of the planning session's turn</p>
                  <ul>
                    {each.findings.map((finding) => (
                      <li key={finding}>{finding}</li>
                    ))}
                  </ul>
                </div>
              )}
            </details>
          </li>
        ))}
      </ol>
    </>
  );
}
