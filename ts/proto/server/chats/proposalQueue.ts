export function proposalQueue() {
  const pending = new Map<string, Promise<unknown>>();
  return {
    run<T>(project: string, answer: () => Promise<T>): Promise<T> {
      const next = (pending.get(project) ?? Promise.resolve()).then(answer, answer);
      pending.set(project, next);
      return next.finally(() => {
        if (pending.get(project) === next) pending.delete(project);
      });
    },
  };
}
