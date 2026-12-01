// What a check found about a part of a proposed roadmap, one line each under one label; nothing
// where it found nothing.
export function PartNotes({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <div class="part-note">
      <span class="label">Automatic check</span>
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </div>
  );
}
