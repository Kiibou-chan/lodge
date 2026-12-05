// The settings that say how a run is done, and who decides the detail questions of each area:
// read with what each scope inherits, set or cleared one at a time.
import {
  ADDED_OWNER,
  AREA_PREFIX,
  type Area,
  areaKey,
  BUILT_IN_AREAS,
  DEFAULT_OWNERS,
  type OwnedArea,
  type Owner,
} from "../../shared/areas.ts";
import { JUDGED_CHECKS } from "../../shared/build.ts";
import { TIMINGS, timingFallback, timingKey } from "../../shared/checkTiming.ts";
import type { Listed } from "../../shared/planCalls.ts";
import {
  EFFORTS,
  effortKey,
  MODELS,
  modelKey,
  type Ran,
  SESSION_KINDS,
  type SessionKind,
  type Setting,
  SUGGESTION_USES,
  SUGGESTIONS_KEY,
  WITHOUT_KEY,
} from "../../shared/sessions.ts";
import {
  FAILS_KEY,
  LANGUAGE_KEY,
  LANGUAGES,
  LATER_KEY,
  templateRefusal,
} from "../../shared/shapeCode.ts";
import {
  answerPermission,
  buildPermissions,
  type Permission,
  type PermissionAnswer,
  refreshBuildPermissions,
  useBuildPolicy,
} from "../builds/approved.ts";
import { chainOf, type Place, scopeKey, settingAlong } from "./chain.ts";
import type { KeptSettings } from "./keep.ts";
import { stackAlong } from "./stack.ts";

interface Deps {
  readonly kept: KeptSettings;
  readonly save: (settings: KeptSettings) => Promise<void>;
  // A project's chat, which says where a plan or a row stands.
  readonly events: (project: string) => readonly Listed[];
  // What holds where no scope sets a key.
  readonly fallback: (key: string) => string | null;
}
type Body = Readonly<Record<string, unknown>>;
const OWNERS: readonly Owner[] = ["author", "session"];
const DEFAULT_USE = "use";
const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");

// The values a key takes; null for a key there is not.
function choicesOf(key: string): readonly string[] | null {
  if (key === "build.commands") return ["ask", "all"];
  if (key === "build.sandbox") return ["on", "off"];
  if (key === WITHOUT_KEY) return ["off", "on"];
  if (key === LANGUAGE_KEY) return LANGUAGES;
  if (key === SUGGESTIONS_KEY) return SUGGESTION_USES;
  if (key.startsWith(AREA_PREFIX)) return OWNERS;
  if (timingFallback(key) !== null) return TIMINGS;
  for (const kind of SESSION_KINDS) {
    if (key === modelKey(kind)) return MODELS;
    if (key === effortKey(kind)) return EFFORTS;
  }
  return null;
}
const sessionKeys = (kinds: readonly SessionKind[]) =>
  kinds.flatMap((kind) => [modelKey(kind), effortKey(kind)]);
// The keys a scope can set: a row says how it is built, a plan how it is planned and built.
function keysAt(place: Place): readonly string[] {
  if (place.row !== undefined) return sessionKeys(["building"]);
  if (place.plan !== undefined) return sessionKeys(["planning", "building"]);
  return [
    ...sessionKeys(SESSION_KINDS),
    SUGGESTIONS_KEY,
    ...JUDGED_CHECKS.map(timingKey),
    "build.commands",
    "build.sandbox",
    WITHOUT_KEY,
    LANGUAGE_KEY,
    FAILS_KEY,
    LATER_KEY,
  ];
}
// The settings whose value is free text: a template, checked as the page projects it.
const templateOf = (key: string) =>
  key === FAILS_KEY ? "fails" : key === LATER_KEY ? "later" : null;
const placeIn = (body: Body): Place => ({
  project: typeof body["project"] === "string" ? body["project"] : null,
  plan: typeof body["plan"] === "string" ? body["plan"] : undefined,
  row: typeof body["row"] === "string" ? body["row"] : undefined,
});

export function settingDesk({ kept, save, events, fallback }: Deps) {
  let settings = kept;
  const linksOf = (place: Place) => {
    const use =
      place.row === undefined
        ? DEFAULT_USE
        : settingOf(SUGGESTIONS_KEY, { project: place.project }).value;
    return chainOf(place, place.project === null ? [] : events(place.project), use === "use");
  };
  const defaultOwner = (id: string) =>
    DEFAULT_OWNERS[id] ?? (id.startsWith("a-") ? ADDED_OWNER : "session");
  const fallbackOf = (key: string) =>
    key.startsWith(AREA_PREFIX)
      ? defaultOwner(key.slice(AREA_PREFIX.length))
      : key === "build.commands"
        ? "ask"
        : key === "build.sandbox"
          ? "on"
          : key === WITHOUT_KEY
            ? "off"
            : key === LANGUAGE_KEY
              ? "typescript"
              : fallback(key);
  // The value of a key at a place, and where it came from.
  const settingOf = (key: string, place: Place): Setting =>
    settingAlong(settings, key, linksOf(place), fallbackOf(key));
  // What would hold at a place if it set nothing itself.
  const aboveOf = (key: string, place: Place): Setting =>
    settingAlong(settings, key, linksOf(place).slice(1), fallbackOf(key));
  const ownOf = (key: string, place: Place) => settings.values[scopeKey(place)]?.[key] ?? null;
  const areaList = (project: string | null): readonly Area[] => [
    ...BUILT_IN_AREAS,
    ...(settings.areas["all"] ?? []),
    ...(project === null ? [] : (settings.areas[project] ?? [])),
  ];
  // The areas of a project with who decides each one's questions.
  const areasOf = (project: string | null): readonly OwnedArea[] =>
    areaList(project).map((area) => ({
      ...area,
      owner: settingOf(areaKey(area.id), { project }).value as Owner,
      added: area.id.startsWith("a-"),
    }));
  const write = async (next: KeptSettings) => {
    settings = next;
    await save(settings);
    refreshBuildPermissions();
  };
  const set = async (body: Body) => {
    const place = placeIn(body);
    const key = String(body["key"]);
    const choices = choicesOf(key);
    const here = key.startsWith(AREA_PREFIX)
      ? place.plan === undefined &&
        place.row === undefined &&
        areaList(place.project).some((area) => areaKey(area.id) === key)
      : keysAt(place).includes(key);
    const template = templateOf(key);
    if ((choices === null && template === null) || !here)
      throw new Error(`No setting “${key}” is set here.`);
    const value = body["value"];
    if (value !== null && template !== null) {
      const refused = templateRefusal(template, String(value));
      if (refused !== null) throw new Error(`The template does not work. ${refused}`);
    } else if (value !== null && choices !== null && !choices.includes(String(value)))
      throw new Error(`“${String(value)}” is not a value of this setting: ${choices.join(", ")}.`);
    const scope = scopeKey(place);
    const { [key]: _gone, ...rest } = settings.values[scope] ?? {};
    await write({
      ...settings,
      values: {
        ...settings.values,
        [scope]: value === null ? rest : { ...rest, [key]: String(value).trim() },
      },
    });
  };
  const permissions = (project: string) => settings.buildPermissions?.[scopeKey({ project })] ?? [];
  const matches = (left: Permission, right: Permission) =>
    left.kind === right.kind && left.text === right.text;
  const savePermissions = (project: string, list: readonly Permission[]) =>
    write({
      ...settings,
      buildPermissions: { ...settings.buildPermissions, [scopeKey({ project })]: list },
    });
  useBuildPolicy({
    all: (project) =>
      settingOf("build.commands", { project }).value === "all" ||
      settingOf(WITHOUT_KEY, { project }).value === "on",
    sandbox: (project) => settingOf("build.sandbox", { project }).value !== "off",
    approved: (project, permission) =>
      permissions(project).some((entry) => matches(entry, permission)),
    save: async (project, permission, answer) => {
      if (answer === "all") await set({ project, key: "build.commands", value: "all" });
      if (answer === "disable") await set({ project, key: "build.sandbox", value: "off" });
      if (answer === "always" && !permissions(project).some((entry) => matches(entry, permission)))
        await savePermissions(project, [...permissions(project), permission]);
    },
  });
  const addArea = async (body: Body) => {
    const project = placeIn(body).project;
    const name = typeof body["name"] === "string" ? body["name"].trim() : "";
    if (name === "") throw new Error("Write the area's name, and add it again.");
    const id = `a-${slug(name)}`;
    if (areaList(project).some((area) => area.id === id || area.name === name))
      throw new Error(`An area “${name}” is there already.`);
    const at = project ?? "all";
    const what = typeof body["what"] === "string" ? body["what"].trim() : "";
    await write({
      ...settings,
      areas: { ...settings.areas, [at]: [...(settings.areas[at] ?? []), { id, name, what }] },
    });
  };
  const read = (place: Place) => ({
    values: Object.fromEntries(
      keysAt(place).map((key) => [key, { own: ownOf(key, place), above: aboveOf(key, place) }]),
    ),
    buildPermissions: place.project === null ? [] : permissions(place.project),
    areas:
      place.plan === undefined && place.row === undefined
        ? areasOf(place.project).map((area) => ({
            ...area,
            own: ownOf(areaKey(area.id), place),
            above: aboveOf(areaKey(area.id), place),
          }))
        : [],
  });
  // Every level of each key a place can set, with the one that holds.
  const stacks = (place: Place) =>
    keysAt(place)
      .filter((key) => templateOf(key) === null && key !== LANGUAGE_KEY)
      .map((key) => ({
        key,
        levels: stackAlong(settings, key, linksOf(place), fallbackOf(key)),
      }));
  return {
    settingOf,
    areasOf,
    // What a session of a kind runs with at a place.
    ranWith(kind: SessionKind, place: Place): Ran {
      return {
        model: settingOf(modelKey(kind), place).value ?? "sonnet",
        effort: settingOf(effortKey(kind), place).value,
      };
    },
    async answer(operation: string, body: Body): Promise<unknown> {
      if (operation === "settings-read") return read(placeIn(body));
      if (operation === "setting-stack") return stacks(placeIn(body));
      if (operation === "build-permissions")
        return typeof body["project"] === "string" ? buildPermissions(body["project"]) : [];
      if (operation === "build-permission-answer" && typeof body["project"] === "string") {
        await answerPermission(
          body["project"],
          String(body["id"]),
          body["answer"] as PermissionAnswer,
        );
        return {};
      }
      if (operation === "build-permission-revoke" && typeof body["project"] === "string") {
        await savePermissions(
          body["project"],
          permissions(body["project"]).filter(
            (entry) => entry.kind !== body["kind"] || entry.text !== body["text"],
          ),
        );
        return read(placeIn(body));
      }
      if (operation === "setting-set") await set(body);
      else if (operation === "area-add") await addArea(body);
      else return undefined;
      return read(placeIn(body));
    },
  };
}
