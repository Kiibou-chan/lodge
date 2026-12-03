// A project's records laid out as a map, as the server reads it from the chat's list: each record
// in its area, each part's contract lines at the side, and the lines between them. The page draws
// it; both read the shapes from here.

export interface MapRecord {
  // What contract lines and rows name it by: its decision's ID, or an entry's where the decision
  // made several.
  readonly key: string;
  readonly title: string;
  readonly area: string;
  // The part of the roadmap that holds it, if any.
  readonly part: string | null;
  // said: from the author's words. inferred: the session's own.
  readonly basis: "said" | "inferred";
  // Whether a row that names it is built.
  readonly built: boolean;
  // The later record that replaced it, where one did.
  readonly replacedBy: string | null;
  // The open points that ask about it.
  readonly points: readonly string[];
}
export interface MapArea {
  readonly name: string;
  readonly records: readonly MapRecord[];
}
// One line of a part's or a subpart's contract; `n` counts from 1.
export interface MapLine {
  readonly id: string;
  readonly n: number;
  readonly text: string;
  // The records it comes from, by key; empty where the session wrote it.
  readonly from: readonly string[];
}
export interface MapPoint {
  readonly id: string;
  readonly text: string;
}
// The contract of a part, or of a subpart under it, with the open points that wait in it.
export interface MapGroup {
  readonly of: string;
  readonly name: string;
  readonly sub: boolean;
  readonly lines: readonly MapLine[];
  readonly points: readonly MapPoint[];
}
// backs: a record a contract line comes from. replaced: a record and the later one in its place.
export interface MapLink {
  readonly from: string;
  readonly to: string;
  readonly kind: "backs" | "replaced";
}
export interface RecordMap {
  readonly areas: readonly MapArea[];
  readonly groups: readonly MapGroup[];
  // Open points that belong to no part yet.
  readonly loose: readonly MapPoint[];
  readonly links: readonly MapLink[];
}
