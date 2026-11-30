// What a check found about a part of a proposed roadmap, one line each; nothing where it found
// nothing.
export function PartNotes({ notes }: { notes: readonly string[] }) {
  return (
    <>
      {notes.map((note) => (
        <p key={note} class="part-note">
          <span class="label">Automatic check</span>
          {note}
        </p>
      ))}
    </>
  );
}
