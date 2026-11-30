import type { Place } from "../frame/places.ts";

export function StubScreen({ place }: { readonly place: Place }) {
  const stub = place.stub;
  return (
    <section class="screen stub">
      <header class="screen-head">
        <h1>{place.label}</h1>
      </header>
      <div class="stub-body">
        <place.icon size={28} aria-hidden="true" />
        <p>{stub?.what}</p>
        <p class="meta">
          {stub?.step ? `Step ${stub.step} of the prototype.` : "Not planned as a step yet."}
          {stub?.spec ? ` Follows ${stub.spec}.` : ""}
        </p>
      </div>
    </section>
  );
}
