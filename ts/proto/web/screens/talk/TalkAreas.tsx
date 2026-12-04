import type { Talk } from "../../../shared/talk.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { count } from "../../parts/count.ts";

// The areas of a talk as a map: each area a card with the things that belong to it, and under
// them what the talk settled there. A settled thing of no listed area stands under its own name.
export function TalkAreas({ talk }: { readonly talk: Talk }) {
  const settled = talk.settled.filter((each) => !each.assumption || each.assumes !== null);
  const named = new Set(talk.areas.map((area) => area.name));
  const areas = [
    ...talk.areas,
    ...[...new Set(settled.map((each) => each.area))]
      .filter((name) => !named.has(name))
      .map((name) => ({ name, decides: "session" as const, belongs: [] })),
  ];
  if (areas.length === 0) return null;
  return (
    <>
      <h3>Areas, with what is settled in each</h3>
      <div class="talk-areas">
        {areas.map((area) => {
          const own = settled.filter((each) => each.area === area.name);
          return (
            <section key={area.name} class="talk-area" data-decides={area.decides}>
              <h4>
                {area.name}
                <span class="tag">
                  {area.decides === "author" ? "You decide" : "The sessions decide"}
                </span>
              </h4>
              {area.belongs.length > 0 && (
                <ul class="talk-belongs" aria-label="Things in this area">
                  {area.belongs.map((thing) => (
                    <li key={thing}>{thing}</li>
                  ))}
                </ul>
              )}
              {own.length > 0 && (
                <details class="talk-settled">
                  <summary>{count(own.length, "settled thing")}</summary>
                  <ul>
                    {own.map((each) => (
                      <li key={each.id}>
                        <p>
                          <strong>{each.thing}:</strong> {each.text}
                        </p>
                        <p class="meta">
                          {each.assumes !== null && "Assumes your answer to a question above. "}
                          Rests on: {each.source}
                        </p>
                        <SayAbout
                          about={{
                            key: `talk-${each.id}`,
                            label: "Settled in the talk",
                            text: `${each.thing}: ${each.text}`,
                            id: each.key,
                          }}
                        />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
