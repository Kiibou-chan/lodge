import { ChevronLeft } from "lucide-preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Link, useLocation } from "wouter-preact";
import { dayOf, type RecordText, type Settled, type Term } from "../../../shared/terms.ts";
import { changeTerm, confirmTerm, removeTerm } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { useAction } from "../../parts/useAction.ts";
import { type Source, sourcesOf } from "./termSources.ts";

interface Props {
  readonly project: string;
  readonly term: Term;
  // The chat's records as text, for the titles of the records that use the term.
  readonly records: readonly RecordText[];
  // The chat's events, for what the term comes from.
  readonly events: Parameters<typeof sourcesOf>[1];
  readonly onChanged: () => void;
}
const HOW = { defined: "Defined", approved: "Approved", changed: "Changed" } as const;
const settledWords = ({ by, how, at }: Settled) => `${HOW[how]} by ${by} on ${dayOf(at)}`;

function Where({ project, source }: { readonly project: string; readonly source: Source }) {
  if (source.said !== undefined) return <span>{source.said}</span>;
  if (source.record)
    return <Ref project={project} id={source.record.id} title={source.record.title} />;
  if (source.name !== undefined) return <span>{source.name}</span>;
  return <Ref project={project} id={source.id} />;
}

// One term: what it means, where the meaning comes from, who settled it and when, the records
// that use it, and the meanings it replaced. The author confirms it as it stands or changes it.
export function TermPage({ project, term, records, events, onChanged }: Props) {
  const [, navigate] = useLocation();
  const action = useAction("The term was not saved");
  const [means, setMeans] = useState(term.means);
  const [changing, setChanging] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (changing) field.current?.focus();
  }, [changing]);
  const titles = new Map(records.map((each) => [each.id, each.title]));
  const run = (task: () => Promise<unknown>) =>
    void action.run(async () => {
      await task();
      setChanging(false);
      onChanged();
    });
  return (
    <article class="detail record term-page">
      <Link href={recordPath(project)} class="back">
        <ChevronLeft size={16} aria-hidden="true" />
        Records
      </Link>
      <h2 class="question">{term.word}</h2>
      <p class="statement term-means">{term.means}</p>
      <div class="term-lines">
        <p class="meta">
          {settledWords(term.settled)}
          {term.area !== null && ` · ${term.area}`}
        </p>
        <p>
          <span class="meta">Comes from:</span>
          {term.from.length === 0 && <span class="meta">nothing recorded</span>}
          {sourcesOf(term.from, events).map((source) => (
            <Where key={source.id} project={project} source={source} />
          ))}
        </p>
        <p>
          <span class="meta">Used in:</span>
          {term.uses.length === 0 && <span class="meta">no record yet</span>}
          {term.uses.map((id) => (
            <Ref key={id} project={project} id={id} title={titles.get(id)} />
          ))}
        </p>
        {term.earlier.length > 0 && (
          <div>
            <span class="meta">Earlier meanings:</span>
            <ul class="term-earlier">
              {term.earlier.map((each) => (
                <li key={each.id}>
                  {each.means} <span class="meta">({settledWords(each.settled)})</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {changing ? (
        <form
          class="text-form term-change"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => changeTerm(project, term.id, means.trim()));
          }}
        >
          <label>
            <span class="label">What “{term.word}” means</span>
            <textarea
              ref={field}
              rows={4}
              value={means}
              onInput={(event) => setMeans(event.currentTarget.value)}
            />
          </label>
          <div class="term-actions">
            <Button
              type="submit"
              variant="primary"
              disabled={action.pending || means.trim() === "" || means.trim() === term.means}
            >
              Save the meaning
            </Button>
            <Button onClick={() => setChanging(false)}>Keep the meaning</Button>
          </div>
        </form>
      ) : (
        <div class="term-actions">
          {term.settled.by !== "you" && (
            <Button
              variant="primary"
              disabled={action.pending}
              onClick={() => run(() => confirmTerm(project, term.id))}
            >
              Approve the meaning
            </Button>
          )}
          <Button
            onClick={() => {
              setMeans(term.means);
              setChanging(true);
            }}
          >
            Change the meaning
          </Button>
          <Button
            disabled={action.pending}
            onClick={() =>
              run(async () => {
                await removeTerm(project, term.id);
                navigate(recordPath(project));
              })
            }
          >
            Remove the term
          </Button>
        </div>
      )}
      <Failure of={action} />
    </article>
  );
}
