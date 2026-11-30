// A project's mark and its label, which the server has no setting for yet: kept in memory, by
// project.
interface Mark {
  // The name of an icon, or null for the project's initials.
  readonly icon: string | null;
  // The name of a colour, or null for the one derived from the project's name.
  readonly hue: string | null;
}

export function markDesk() {
  const marks = new Map<string, Mark>();
  // The name a project is shown under once it was renamed; the server's key stays its first name.
  const labels = new Map<string, string>();
  return {
    label: (project: string) => labels.get(project),
    rename: (project: string, label: string) => void labels.set(project, label),
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Record<string, unknown>): unknown {
      if (operation === "project-marks")
        return { marks: Object.fromEntries(marks), labels: Object.fromEntries(labels) };
      if (operation !== "project-mark-set") return undefined;
      marks.set(body["project"] as string, body["mark"] as Mark);
      return {};
    },
  };
}
