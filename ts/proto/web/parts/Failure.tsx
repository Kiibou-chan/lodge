interface Props {
  // The `useAction` or `useLoad` whose request may have failed.
  readonly of: { readonly error: string | null; readonly what: string };
  // Drawn as the text of a page that could not be shown.
  readonly page?: boolean;
}
export const failureText = ({ error, what }: Props["of"]) => `${what}: ${error}`;

// What did not happen, then the server's own message after a colon; nothing while the request has
// not failed.
export function Failure({ of, page }: Props) {
  return of.error ? (
    <p class={page ? "empty error" : "error"} role="alert">
      {failureText(of)}
    </p>
  ) : null;
}
