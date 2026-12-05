import type { FolderCard } from "../../../../shared/shapeFolders.ts";
import { count } from "../../../parts/count.ts";
import { FILE_HEAD, HEAD, type PlacedCard } from "./folderLayout.ts";
import { MapName } from "./MapBox.tsx";

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

// One file's head and a row for each of its names.
function FileBlock({
  path,
  names,
  rows,
}: {
  readonly path: string;
  readonly names: readonly string[];
  readonly rows: ReadonlyMap<string, number>;
}) {
  return (
    <>
      <div class="map-head" style={`height:${FILE_HEAD}px`}>
        <code class="map-path" title={path}>
          {baseName(path)}
        </code>
      </div>
      {names.map((key) => (
        <MapName key={key} nameKey={key} height={rows.get(key) ?? 0} />
      ))}
    </>
  );
}

const Aside = ({ row }: { readonly row: number }) => (
  <p class="meta folder-aside" style={`height:${row}px`}>
    Nothing in the shape uses it.
  </p>
);

function Counts({ card }: { readonly card: FolderCard }) {
  return (
    <span class="meta">
      {count(card.files.length, "file")}, {count(card.names, "name")}
    </span>
  );
}

// A folder on the map: its path, how many files and names it holds, and its files' names; opened
// in place, its files in rows from user to used, each with its names. A file directly under the
// top folder is a card of its own, with its names. Each file of an open folder stands at the place
// the layout gives it, counted from the card's top left, border included.
export function FolderCardView({
  placed,
  row,
  onToggle,
}: {
  readonly placed: PlacedCard;
  readonly row: number;
  readonly onToggle: () => void;
}) {
  const { card, rect, files, rows } = placed;
  const aside = card.aside && <Aside row={row} />;
  if (card.kind === "file") {
    const [file] = card.files;
    return (
      <foreignObject width={rect.width} height={rect.height}>
        <div class="map-card folder-card" data-aside={card.aside || undefined}>
          <div class="map-head" style={`height:${FILE_HEAD}px`}>
            <code class="map-path">{card.path}</code>
          </div>
          {file?.names.map((key) => (
            <MapName key={key} nameKey={key} height={rows.get(key) ?? 0} />
          ))}
          {aside}
        </div>
      </foreignObject>
    );
  }
  return (
    <foreignObject width={rect.width} height={rect.height}>
      <div
        class="map-card folder-card"
        data-aside={card.aside || undefined}
        data-open={card.open || undefined}
      >
        <button
          type="button"
          class="map-head folder-head"
          style={`height:${HEAD}px`}
          aria-expanded={card.open}
          title={card.open ? "Close this folder" : "Open this folder"}
          onClick={onToggle}
        >
          <code class="map-path">{card.path}</code>
          <Counts card={card} />
        </button>
        {card.open ? (
          <div class="folder-files">
            {card.files.map((file) => {
              const at = files.get(`file:${file.path}`);
              return (
                at && (
                  <div
                    key={file.path}
                    class="folder-file"
                    style={`left:${at.x}px;top:${at.y}px;width:${at.width}px`}
                  >
                    <FileBlock path={file.path} names={file.names} rows={rows} />
                  </div>
                )
              );
            })}
          </div>
        ) : (
          card.files.map((file) => (
            <div
              key={file.path}
              class="map-row folder-name"
              style={`height:${rows.get(file.path) ?? row}px`}
            >
              <code title={file.path}>{baseName(file.path)}</code>
            </div>
          ))
        )}
        {aside}
      </div>
    </foreignObject>
  );
}
