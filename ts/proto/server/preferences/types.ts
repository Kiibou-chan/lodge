// What a check found about a working preference when it was saved. fixed: it asks for something
// no preference can change, so no session is given it; project: it says what a project does and
// not how a session works; conflict: it disagrees with another sentence.
export interface PreferenceFinding {
  readonly kind: "fixed" | "project" | "conflict";
  readonly text: string;
}
// One sentence on how sessions work with the person, in her words.
export interface Preference {
  readonly id: string;
  readonly text: string;
  // The project it holds for, or "all" for every project.
  readonly scope: string;
  readonly at: string;
  readonly finding?: PreferenceFinding;
  // Whether its check still runs.
  readonly checking?: boolean;
}
// A preference as a session's call names it, kept with the call so that the page can still show
// it once the sentence was changed or removed.
export interface Followed {
  readonly id: string;
  readonly text: string;
  readonly scope: "all" | "project";
}
