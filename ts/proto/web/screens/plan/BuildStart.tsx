import { Link } from "wouter-preact";
import { Button } from "../../parts/Button.tsx";
import { projectSettingsPath } from "../../parts/taskPaths.ts";

// Why nothing can be built in a prototype without real sessions.
export const NOT_LIVE =
  "Builders do not run here: this prototype was started without a real session.";

// That the project has no folder to build in, with the way to its settings where she chooses one.
export function NoFolder({ project }: { readonly project: string }) {
  return (
    <span class="meta">
      This project has no folder to build in.{" "}
      <Link href={projectSettingsPath(project)}>Choose its folder in the project's settings</Link>,
      then start building.
    </span>
  );
}

interface Props {
  readonly pending: boolean;
  readonly onStart: () => void;
}
// The button that builds every ready step, with what it does.
export function StartAll({ pending, onStart }: Props) {
  return (
    <>
      <Button variant="primary" disabled={pending} onClick={onStart}>
        Start building
      </Button>
      <span class="meta">
        Builds every step that is ready, one after another, in the project's folder.
      </span>
    </>
  );
}
