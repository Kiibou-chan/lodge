import type { Held } from "../../api/types.ts";

// What a held item holds: the drafts of an addition, or the words of an act or a message.
export function HeldContent({ held }: { readonly held: Held }) {
  if (held.kind === "add")
    return (
      <div class="held">
        {held.drafts.map((draft) => (
          <article key={draft.name} class="draft">
            {held.drafts.length > 1 && <h3>{draft.title ?? draft.name}</h3>}
            {draft.problem && <p class="error">{draft.problem}</p>}
            <p>{draft.statement ?? draft.intro ?? draft.text}</p>
            {draft.quote && (
              <blockquote>
                {draft.quote.text}
                <footer>
                  {draft.quote.where}, {draft.quote.when}
                </footer>
              </blockquote>
            )}
          </article>
        ))}
      </div>
    );
  return (
    <div class="held">
      <blockquote>
        {held.kind === "act" ? held.words : held.text}
        <footer>
          {held.where}
          {held.when && `, ${held.when}`}
        </footer>
      </blockquote>
      {held.kind === "act" && <p class="hint">{held.status}</p>}
    </div>
  );
}
