const NUMBERED = /^(\d+[a-z]?)\. (.*)$/;
const CITED = /\brules? \d+[a-z]?(?:(?: to | and |, )\d+[a-z]?)*/gi;

// The numbered rules of the "Rules" section of the talk's rules, by number, each as one line of
// words: a rule runs from its number to the next blank line or numbered rule.
export function ruleTexts(markdown: string): ReadonlyMap<string, string> {
  const texts = new Map<string, string>();
  const from = markdown.indexOf("\n## Rules");
  if (from < 0) return texts;
  let id: string | null = null;
  for (const line of markdown.slice(from + 1).split("\n")) {
    const numbered = NUMBERED.exec(line);
    if (numbered?.[1] !== undefined) {
      id = numbered[1];
      texts.set(id, numbered[2] ?? "");
    } else if (line.trim() === "" || line.startsWith("#")) id = null;
    else if (id !== null) texts.set(id, `${texts.get(id) ?? ""} ${line.trim()}`);
  }
  return texts;
}

// The numbers of the rules a text cites ("rule 4a", "rules 1 to 4a"), each once, in the order
// they first appear.
export function citedRules(text: string): readonly string[] {
  const ids = (text.match(CITED) ?? []).flatMap((phrase) => phrase.match(/\d+[a-z]?/g) ?? []);
  return [...new Set(ids)];
}
