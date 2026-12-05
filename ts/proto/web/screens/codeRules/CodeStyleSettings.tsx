import { useState } from "preact/hooks";
import {
  codeStyle,
  FAILS_KEY,
  LANGUAGE_KEY,
  LANGUAGE_WORDS,
  LANGUAGES,
  LATER_KEY,
  templateRefusal,
} from "../../../shared/shapeCode.ts";
import { readSettings, type ScopeValue, setSetting } from "../../api/settings.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { labelOf } from "../../state/marks.ts";
import { useScope } from "../../state/scope.ts";
import { styleOfSettings } from "../shape/code/style.ts";

interface TemplateProps {
  readonly label: string;
  readonly hint: string;
  readonly saved: ScopeValue | undefined;
  // What holds where nothing is set: the language's own template.
  readonly standard: string;
  readonly which: "fails" | "later";
  readonly pending: boolean;
  readonly onSet: (value: string | null) => void;
}
function TemplateField({ label, hint, saved, standard, which, pending, onSet }: TemplateProps) {
  const [text, setText] = useState(saved?.own ?? "");
  const refused = text.trim() === "" ? null : templateRefusal(which, text);
  return (
    <div class="setting-select code-template">
      <label>
        <span class="label">{label}</span>
        <input
          type="text"
          value={text}
          placeholder={saved?.above.value ?? standard}
          onInput={(event) => setText(event.currentTarget.value)}
        />
      </label>
      <span class="meta">{hint}</span>
      {refused && <span class="meta">{refused}</span>}
      <span class="button-row">
        <Button
          disabled={pending || text.trim() === "" || refused !== null}
          onClick={() => onSet(text.trim())}
        >
          Save the template
        </Button>
        <Button
          disabled={pending || saved?.own == null}
          onClick={() => {
            setText("");
            onSet(null);
          }}
        >
          Remove this template
        </Button>
      </span>
    </div>
  );
}

// How the shape of the code is written for all projects or for the open one, nearest setting
// first: the language, and the templates for a result that can fail and one that arrives later.
export function CodeStyleSettings() {
  const scope = useScope();
  const place = { project: scope };
  const loaded = useLoad(() => readSettings(place), [scope], "The code settings did not load");
  const action = useAction("The setting was not changed");
  const set = (key: string, value: string | null) =>
    void action.run(() => setSetting(place, key, value).then(loaded.reload));
  const values = loaded.data?.values ?? {};
  const style = styleOfSettings(values);
  const standard = codeStyle(style.language, null, null);
  const language = values[LANGUAGE_KEY];
  return (
    <section class="rule-group code-style">
      <h2>How the shape of the code is written</h2>
      <p class="meta">
        Each name that another step uses is shown with its signature, written in this language.{" "}
        {scope === null
          ? "What is set here applies to every project that does not set its own."
          : `What is set here applies to ${labelOf(scope)} only.`}
      </p>
      <Failure of={loaded} />
      <Failure of={action} />
      {loaded.data && (
        <>
          <label class="scope-switch">
            <span class="label">Language</span>
            <select
              disabled={action.pending}
              value={language?.own ?? ""}
              onChange={(event) => set(LANGUAGE_KEY, event.currentTarget.value || null)}
            >
              <option value="">
                {scope === null ? "Use the default" : "Use the setting for all projects"} (
                {LANGUAGE_WORDS[codeStyle(language?.above.value ?? null, null, null).language]})
              </option>
              {LANGUAGES.map((each) => (
                <option key={each} value={each}>
                  {LANGUAGE_WORDS[each]}
                </option>
              ))}
            </select>
          </label>
          {style.language !== "plain" && (
            <>
              <TemplateField
                key={`${scope}/fails/${values[FAILS_KEY]?.own ?? ""}`}
                label="Template for a result that can fail"
                hint="T stands for the result and E for the kinds of failure, as in Result<T, E>."
                saved={values[FAILS_KEY]}
                standard={standard.fails}
                which="fails"
                pending={action.pending}
                onSet={(value) => set(FAILS_KEY, value)}
              />
              <TemplateField
                key={`${scope}/later/${values[LATER_KEY]?.own ?? ""}`}
                label="Template for a result that arrives later"
                hint="T stands for the result, as in Promise<T>. A word without T, such as suspend, goes before the function."
                saved={values[LATER_KEY]}
                standard={standard.later}
                which="later"
                pending={action.pending}
                onSet={(value) => set(LATER_KEY, value)}
              />
            </>
          )}
        </>
      )}
    </section>
  );
}
