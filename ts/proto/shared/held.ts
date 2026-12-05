// Which entries of a chat's records stand, as the server and the page both read them.

// What an `add` call of a chat carries that decides what stands.
export interface AddCall {
  readonly record: string;
  readonly entry: string;
  readonly title: string;
  readonly replaces?: string | undefined;
  readonly extends?: string | undefined;
  readonly merges?: readonly string[] | undefined;
  readonly part?: string | undefined;
  readonly entries?:
    | readonly {
        readonly id: string;
        readonly title: string;
        readonly text?: string | undefined;
        readonly part?: string | undefined;
      }[]
    | undefined;
}
// One entry of a record, as a part holds it. A record with one entry is held under the record's
// own ID, an entry of a record with several under the entry's.
export interface Held {
  readonly key: string;
  readonly entry: string;
  readonly record: string;
  readonly title: string;
  readonly part?: string;
}

export const heldOf = (add: AddCall): readonly Held[] =>
  add.entries
    ? add.entries.map(({ id, title, part }) => ({
        key: id,
        entry: id,
        record: add.record,
        title,
        ...(part !== undefined ? { part } : {}),
      }))
    : [
        {
          key: add.record,
          entry: add.entry,
          record: add.record,
          title: add.title,
          ...(add.part !== undefined ? { part: add.part } : {}),
        },
      ];

// The records that no later record replaced.
export function notReplaced<T extends AddCall>(adds: readonly T[]): readonly T[] {
  const replaced = new Set(adds.map((each) => each.replaces));
  return adds.filter((each) => !replaced.has(each.record));
}

// What later records took over, by what held it before: a record that extends an entry holds it
// from then on, and so does a record that folds further entries into it.
export const takenOver = (adds: readonly AddCall[]): ReadonlySet<string> =>
  new Set(
    adds.flatMap((each) =>
      each.extends !== undefined ? [each.extends, ...(each.merges ?? [])] : [],
    ),
  );
