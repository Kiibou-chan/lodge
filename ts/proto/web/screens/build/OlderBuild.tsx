import { Link } from "wouter-preact";

// The line at the top of a build's page that is not its step's latest build.
export function OlderBuild({ href }: { readonly href: string }) {
  return (
    <p class="build-older" role="status">
      This is an earlier build of the step. <Link href={href}>Open the latest build</Link>
    </p>
  );
}
