import { useEffect, useRef } from "preact/hooks";
import { type Building, readBuilding } from "../../api/builds.ts";
import { usePolled } from "../../parts/useLoad.ts";

const EVERY_MS = 2000;

// How the building of a project stands, read again every two seconds while `live`. `onChanged`
// is told when a builder starts or ends, since the plans' steps have changed then.
export function useBuilding(project: string, live: boolean, onChanged: () => void) {
  const loaded = usePolled(() => readBuilding(project), [project], EVERY_MS, live);
  const step = loaded.data?.runs.map((run) => run.step).join(" ") ?? null;
  const before = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (before.current !== undefined && before.current !== step) onChanged();
    before.current = step;
  }, [step]);
  return { building: loaded.data as Building | null, reload: loaded.reload };
}
