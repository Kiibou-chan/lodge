import { useState } from "preact/hooks";
import { readFile } from "../../api/folders.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { showsParts } from "./showsParts.ts";

interface Read {
  readonly path: string;
  readonly text: string;
  readonly more: number;
}

// One step of how to see a result, with each address in it a link that opens it and each file of
// the build a button that shows the file here.
export function ShowsStep({
  project,
  step,
  files,
}: {
  readonly project: string;
  readonly step: string;
  readonly files: ReadonlySet<string>;
}) {
  const action = useAction("The file was not read");
  const [read, setRead] = useState<Read | null>(null);
  const show = (path: string) =>
    read?.path === path
      ? setRead(null)
      : void action.run(async () => setRead(await readFile(project, path)));
  return (
    <>
      {showsParts(step, files).map((part, at) =>
        part.kind === "text" ? (
          part.text
        ) : part.kind === "address" ? (
          <a key={at} class="shows-press" href={part.text} target="_blank" rel="noreferrer">
            Open {part.text}
          </a>
        ) : (
          <Button key={at} onClick={() => show(part.text)}>
            {read?.path === part.text ? "Hide " : "Show "}
            <code>{part.text}</code>
          </Button>
        ),
      )}
      <Failure of={action} />
      {read && (
        <>
          <pre class="build-output">{read.text}</pre>
          {read.more > 0 && <p class="meta">{count(read.more, "more line")} not shown</p>}
        </>
      )}
    </>
  );
}
