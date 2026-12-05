const pending = new Map<string, Promise<unknown>>();

export function changeBuildReview<T>(project: string, task: () => Promise<T>): Promise<T> {
  const change = (pending.get(project) ?? Promise.resolve()).then(task, task);
  pending.set(project, change);
  return change.finally(() => {
    if (pending.get(project) === change) pending.delete(project);
  });
}
