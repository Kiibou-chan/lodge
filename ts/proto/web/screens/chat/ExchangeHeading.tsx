import { useEffect } from "preact/hooks";
import { withPartNames } from "../../parts/Refs.tsx";
import { titleOf, wantTitle } from "../../state/titles.ts";

const ABOUT_MAX = 60;
const IDS = /\b[dsk]-[0-9a-z]{6}\b/gu;

// The heading of an exchange: what it is about with parts by their names and records and tasks by
// their titles, cut at 60 characters.
export function exchangeHeading(
  exchange: number,
  about: string,
  parts: ReadonlyMap<string, string>,
  title: (id: string) => string | null,
): string {
  const said = withPartNames(about, parts).replace(IDS, (id) => title(id) ?? id);
  const cut = said.length > ABOUT_MAX ? `${said.slice(0, ABOUT_MAX).trimEnd()}…` : said;
  return cut.trim() === "" ? `Exchange ${exchange}` : `Exchange ${exchange} · ${cut}`;
}

interface Props {
  readonly project: string;
  readonly exchange: number;
  readonly about: string;
  readonly parts: ReadonlyMap<string, string>;
}
export function ExchangeHeading({ project, exchange, about, parts }: Props) {
  const ids = [...new Set(about.match(IDS) ?? [])];
  useEffect(() => {
    for (const id of ids) wantTitle(project, id);
  }, [project, ids.join()]);
  return (
    <div class="chat-topic">
      <h2>{exchangeHeading(exchange, about, parts, (id) => titleOf(project, id))}</h2>
    </div>
  );
}
