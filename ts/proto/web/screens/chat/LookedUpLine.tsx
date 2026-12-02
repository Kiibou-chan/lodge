import { stamp } from "../../parts/stamp.ts";
import type { LookedUp } from "./view.ts";

// What the line says before it is opened, in the words the running turn's list uses.
function summary(sources: LookedUp["sources"]): string {
  const searches = sources.filter((each) => each.how === "web-search").length;
  const pages = sources.length - searches;
  const said = [
    searches === 0
      ? ""
      : searches === 1
        ? "searched the web"
        : `searched the web ${searches} times`,
    pages === 0 ? "" : pages === 1 ? "read 1 web page" : `read ${pages} web pages`,
  ]
    .filter(Boolean)
    .join(", ");
  return said.charAt(0).toUpperCase() + said.slice(1);
}
const isAddress = (text: string) => /^https?:\/\//u.test(text);

// A quiet line for what the session looked up outside the chat. Opened, it lists each search as
// it was asked and each page as a link.
export function LookedUpLine({ item }: { readonly item: LookedUp }) {
  return (
    <details class="entry entry-session looked-up" title={stamp(item.at)}>
      <summary>{summary(item.sources)}</summary>
      <ul>
        {item.sources.map((source, index) => (
          <li key={`${index}-${source.text}`}>
            {source.how === "web-search" ? (
              `Searched for “${source.text}”`
            ) : isAddress(source.text) ? (
              <a href={source.text} target="_blank" rel="noreferrer noopener">
                {source.text}
              </a>
            ) : (
              source.text
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}
