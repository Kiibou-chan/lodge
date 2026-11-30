import DOMPurify from "dompurify";
import { marked } from "marked";

// Markdown set as a page; the HTML made from it is cleaned before it is shown, since an agent or
// a file wrote it.
export function Markdown({ text }: { readonly text: string }) {
  const html = DOMPurify.sanitize(marked.parse(text, { async: false }));
  return <div class="markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
