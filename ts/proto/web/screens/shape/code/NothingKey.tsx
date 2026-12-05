// The line that says what the dashed mark means, shown where a file has a type that names nothing.
export function NothingKey({ shown }: { readonly shown: boolean }) {
  if (!shown) return null;
  return (
    <p class="code-refs">
      <span class="code-type" data-nothing>
        Dashed
      </span>
      : names nothing in this shape yet
    </p>
  );
}
