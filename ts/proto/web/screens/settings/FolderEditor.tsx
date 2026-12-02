import { useState } from "preact/hooks";
import { readFolders, setFolder, setHome } from "../../api/folders.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface FieldProps {
  readonly label: string;
  readonly submit: string;
  readonly current: string | null;
  readonly failed: string;
  readonly onSave: (path: string) => Promise<unknown>;
}
// One path with its button; the button waits until the path differs from the one that is set.
function PathField({ label, submit, current, failed, onSave }: FieldProps) {
  const action = useAction(failed);
  const [path, setPath] = useState(current ?? "");
  const wanted = path.trim();
  return (
    <form
      class="name-editor"
      onSubmit={(event) => {
        event.preventDefault();
        void action.run(() => onSave(wanted));
      }}
    >
      <label>
        <span class="label">{label}</span>
        <input
          type="text"
          value={path}
          spellcheck={false}
          onInput={(event) => setPath(event.currentTarget.value)}
        />
      </label>
      <Button type="submit" disabled={action.pending || wanted === "" || wanted === current}>
        {submit}
      </Button>
      <Failure of={action} />
    </form>
  );
}

// Where projects live on this computer: the folder of the open project, and the place new
// projects get their folders under.
export function FolderEditor({ project }: { readonly project: string | null }) {
  const loaded = useLoad(() => readFolders(project), [project], "The folders did not load");
  if (loaded.error) return <Failure of={loaded} />;
  const folders = loaded.data;
  if (!folders) return null;
  return (
    <>
      {project !== null && (
        <>
          <PathField
            key={`folder/${folders.folder}`}
            label="Project folder"
            submit="Set project folder"
            current={folders.folder}
            failed="The folder was not set"
            onSave={(path) => setFolder(project, path).then(loaded.reload)}
          />
          <p class="meta">
            {folders.folder === null
              ? folders.waits
                ? "This project has no folder yet. Enter an existing folder, or set a folder for new projects and this project gets one."
                : "This project has no folder. Enter an existing folder."
              : "A session in this project’s chat reads the files in this folder. It never changes them."}
          </p>
        </>
      )}
      <PathField
        key={`home/${folders.home}`}
        label="Folder for new projects"
        submit="Set folder for new projects"
        current={folders.home}
        failed="The folder for new projects was not set"
        onSave={(path) => setHome(path).then(loaded.reload)}
      />
      <p class="meta">
        A new project gets its own folder inside this one, named after the project. Renaming the
        project does not rename its folder.
      </p>
    </>
  );
}
