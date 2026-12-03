// A unified diff with its added and removed lines marked.
export function DiffLines({ diff }: { readonly diff: string | null }) {
  if (diff === null)
    return (
      <p class="meta">No diff: one of the builds has no commit, or its commits were discarded.</p>
    );
  if (diff === "") return <p class="meta">Both builds wrote the same files with the same text.</p>;
  return (
    <>
      <p class="cmp-legend meta">
        <span data-line="add">Added in the second</span>
        <span data-line="remove">Removed from the first</span>
      </p>
      <pre class="cmp-diff">
        {diff.split("\n").map((line, at) => {
          const kind =
            line.startsWith("+++") || line.startsWith("---")
              ? "file"
              : line.startsWith("+")
                ? "add"
                : line.startsWith("-")
                  ? "remove"
                  : line.startsWith("@@") || line.startsWith("diff ")
                    ? "file"
                    : undefined;
          return (
            <span key={at} data-line={kind}>
              {line}
              {"\n"}
            </span>
          );
        })}
      </pre>
    </>
  );
}
