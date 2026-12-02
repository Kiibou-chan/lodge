import type { LookUp } from "../../api/chat.ts";
import { stamp } from "../../parts/stamp.ts";
import type { LookedUp } from "./view.ts";

// How each kind of look-up counts in the line, in the words the running turn's list uses.
const SAID: Readonly<Record<LookUp, (count: number) => string>> = {
  "web-search": (count) => (count === 1 ? "searched the web" : `searched the web ${count} times`),
  "web-page": (count) => (count === 1 ? "read 1 web page" : `read ${count} web pages`),
  "file-list": (count) =>
    count === 1 ? "listed the project’s files" : `listed the project’s files ${count} times`,
  "file-search": (count) =>
    count === 1 ? "searched the project’s files" : `searched the project’s files ${count} times`,
  file: (count) => (count === 1 ? "read 1 file" : `read ${count} files`),
};
const KINDS = Object.keys(SAID) as LookUp[];
// What the line says before it is opened.
function summary(sources: LookedUp["sources"]): string {
  const said = KINDS.flatMap((how) => {
    const count = sources.filter((each) => each.how === how).length;
    return count === 0 ? [] : [SAID[how](count)];
  }).join(", ");
  return said.charAt(0).toUpperCase() + said.slice(1);
}
const isAddress = (text: string) => /^https?:\/\//u.test(text);

function Source({ how, text }: LookedUp["sources"][number]) {
  switch (how) {
    case "web-search":
      return <>Searched the web for “{text}”</>;
    case "file-search":
      return <>Searched the project’s files for “{text}”</>;
    case "file-list":
      return <>{text === "" ? "Listed the project’s files" : `Listed the files in ${text}`}</>;
    case "file":
      return <code>{text}</code>;
    case "web-page":
      return isAddress(text) ? (
        <a href={text} target="_blank" rel="noreferrer noopener">
          {text}
        </a>
      ) : (
        <>{text}</>
      );
  }
}

// A quiet line for what the session looked up outside the chat. Opened, it lists each search as
// it was asked, each page as a link, and each file by its path.
export function LookedUpLine({ item }: { readonly item: LookedUp }) {
  return (
    <details class="entry entry-session looked-up" title={stamp(item.at)}>
      <summary>{summary(item.sources)}</summary>
      <ul>
        {item.sources.map((source, index) => (
          <li key={`${index}-${source.text}`}>
            <Source how={source.how} text={source.text} />
          </li>
        ))}
      </ul>
    </details>
  );
}
