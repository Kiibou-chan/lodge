import { useState } from "preact/hooks";
import {
  EFFORTS,
  MODELS,
  type SessionKind,
  type SettingFrom,
  SUGGESTION_USES,
  SUGGESTIONS_KEY,
} from "../../../shared/sessions.ts";
import { readStacks, type SettingStack, type StackLevel } from "../../api/drawings.ts";
import { type SettingPlace, setSetting } from "../../api/settings.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { effortName, KIND_WORDS, modelName, USE_WORDS } from "../settings/sessionWords.ts";

interface Props {
  readonly place: SettingPlace;
  // Changes when the settings were changed elsewhere on the page, so that the stacks read again.
  readonly seen?: unknown;
  readonly onChanged?: () => void;
}

const LEVEL_WORDS: Readonly<Record<SettingFrom["kind"], string>> = {
  row: "This row",
  suggestion: "The planner's suggestion",
  plan: "Plan",
  project: "This project",
  all: "All projects",
  default: "The prototype's default",
};
const levelName = (from: SettingFrom) =>
  from.kind === "plan" ? `Plan of “${from.name}”` : LEVEL_WORDS[from.kind];

// What a key is called, and the values it takes with their names.
function keyWords(key: string) {
  if (key === SUGGESTIONS_KEY)
    return {
      name: "The planner's suggestions",
      choices: SUGGESTION_USES as readonly string[],
      value: (value: string | null) =>
        value === null ? "Default" : (USE_WORDS[value as keyof typeof USE_WORDS] ?? value),
    };
  const [, kind = "", what = ""] = key.split(".");
  const name = KIND_WORDS[kind as SessionKind]?.name ?? kind;
  return what === "model"
    ? { name: `${name}: model`, choices: MODELS as readonly string[], value: modelName }
    : { name: `${name}: effort`, choices: EFFORTS as readonly string[], value: effortName };
}

// Where a level is set: a row, a plan, a project, or all projects; the suggestion and the default
// are set nowhere.
function placeOf(from: SettingFrom, place: SettingPlace): SettingPlace | null {
  switch (from.kind) {
    case "row":
      return place;
    case "plan":
      return { project: place.project, plan: from.of };
    case "project":
      return { project: place.project };
    case "all":
      return { project: null };
    default:
      return null;
  }
}

interface LevelProps {
  readonly level: StackLevel;
  readonly words: ReturnType<typeof keyWords>;
  readonly open: boolean;
  readonly settable: boolean;
  readonly pending: boolean;
  readonly onOpen: () => void;
  readonly onSet: (value: string | null) => void;
}
function Level({ level, words, open, settable, pending, onOpen, onSet }: LevelProps) {
  // The default of an effort is null: the command line's own.
  const value =
    level.value !== null || level.from.kind === "default" ? words.value(level.value) : "Not set";
  return (
    <li data-holds={level.holds || undefined} data-empty={level.value === null || undefined}>
      {settable ? (
        <button type="button" class="stack-level" aria-expanded={open} onClick={onOpen}>
          <span>{levelName(level.from)}</span>
          <span class="stack-value">{value}</span>
        </button>
      ) : (
        <span class="stack-level">
          <span>{levelName(level.from)}</span>
          <span class="stack-value">{value}</span>
        </span>
      )}
      {level.holds && <span class="stack-holds">Holds</span>}
      {open && (
        <div class="stack-choices">
          {words.choices.map((choice) => (
            <button
              key={choice}
              type="button"
              class="btn btn-quiet"
              disabled={pending || choice === level.value}
              onClick={() => onSet(choice)}
            >
              {words.value(choice)}
            </button>
          ))}
          {level.value !== null && (
            <button
              type="button"
              class="btn btn-quiet"
              disabled={pending}
              onClick={() => onSet(null)}
            >
              Clear here
            </button>
          )}
        </div>
      )}
    </li>
  );
}

function Stack({
  stack,
  place,
  pending,
  set,
}: {
  readonly stack: SettingStack;
  readonly place: SettingPlace;
  readonly pending: boolean;
  readonly set: (at: SettingPlace, key: string, value: string | null) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const words = keyWords(stack.key);
  return (
    <section class="setting-stack">
      <h3 class="label">{words.name}</h3>
      <ol>
        {stack.levels.map((level, at) => {
          const there = placeOf(level.from, place);
          return (
            <Level
              key={at}
              level={level}
              words={words}
              open={open === at}
              settable={there !== null}
              pending={pending}
              onOpen={() => setOpen(open === at ? null : at)}
              onSet={(value) => {
                if (there !== null) set(there, stack.key, value);
                setOpen(null);
              }}
            />
          );
        })}
      </ol>
    </section>
  );
}

// Whether only the prototype's default gives the setting a value.
const defaultOnly = (stack: SettingStack) =>
  stack.levels.every((level) => level.value === null || level.from.kind === "default");

// What the settings that only the default gives a value are called in one line.
function restWords(plain: number, others: boolean, all: boolean) {
  const holds = `hold${plain === 1 ? "s" : ""} the prototype's default`;
  if (all) return `${count(plain, "setting")} of these ${holds}.`;
  return `${others ? "The other " : ""}${count(plain, "setting")} ${holds}, set at no level.`;
}

// Each setting of a place as a stack of the levels it is looked up at, nearest first, with the
// level whose value holds marked; a level is set or cleared where it stands. The settings that only
// the default gives a value are one line until asked for.
export function SettingStacks({ place, seen, onChanged }: Props) {
  const [all, setAll] = useState(false);
  const loaded = useLoad(
    () => readStacks(place),
    [place.project, place.plan, place.row, seen],
    "Where the settings come from did not load",
  );
  const action = useAction("The setting was not changed");
  const set = (at: SettingPlace, key: string, value: string | null) =>
    void action.run(async () => {
      await setSetting(at, key, value);
      loaded.reload();
      onChanged?.();
    });
  const stacks = loaded.data ?? [];
  const plain = stacks.filter(defaultOnly).length;
  const shown = all ? stacks : stacks.filter((stack) => !defaultOnly(stack));
  return (
    <>
      <Failure of={loaded} />
      <Failure of={action} />
      {shown.length > 0 && (
        <div class="setting-stacks">
          {shown.map((stack) => (
            <Stack key={stack.key} stack={stack} place={place} pending={action.pending} set={set} />
          ))}
        </div>
      )}
      {plain > 0 && (
        <p class="meta stack-rest">
          {restWords(plain, shown.length > 0, all)}{" "}
          <Button variant="quiet" onClick={() => setAll(!all)}>
            {all ? "Show only the settings set somewhere" : "Show their levels"}
          </Button>
        </p>
      )}
    </>
  );
}
