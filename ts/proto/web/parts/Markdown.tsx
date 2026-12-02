import DOMPurify from "dompurify";
import { marked } from "marked";
import { useEffect } from "preact/hooks";
import { useRouter } from "wouter-preact";
import { titleOf, wantTitle } from "../state/titles.ts";
import { recordPath } from "./RecordLink.tsx";
import { taskPath } from "./taskPaths.ts";

const IDS = /\b[dsk]-[0-9a-z]{6}\b/gu;
const pathOf = (project: string, id: string) =>
  id.startsWith("k") ? taskPath(project, id) : recordPath(project, id);

interface Props {
  readonly text: string;
  // The project the text is of; with it, each record or task ID becomes a link under its title.
  readonly project?: string;
}
// Markdown set as a page; the HTML made from it is cleaned before it is shown, since an agent or
// a file wrote it.
export function Markdown({ text, project }: Props) {
  const { base } = useRouter();
  const ids = project === undefined ? [] : [...new Set(text.match(IDS) ?? [])];
  useEffect(() => {
    for (const id of ids) wantTitle(project ?? "", id);
  }, [project, ids.join()]);
  const linked =
    project === undefined
      ? text
      : text.replace(IDS, (id) => {
          const title = (titleOf(project, id) ?? id).replace(/[[\]]/gu, "");
          const path = pathOf(project, id);
          return `[${title}](${path.startsWith("~") ? path.slice(1) : `${base}${path}`})`;
        });
  const html = DOMPurify.sanitize(marked.parse(linked, { async: false }));
  return <div class="markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
