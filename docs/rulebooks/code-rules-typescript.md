# Rules for reviewing TypeScript code

This supplement holds what `code-rules.md` cannot say for every language.
It applies as `code-rules.md` says for supplements.
The tools are typescript-eslint, Prettier or `gts`, and the compiler in strict mode.
Left out because a tool enforces them:
- Formatting (Prettier or `gts`).
- Wrapper types, `@ts-ignore`, namespaces, and `interface` against `type` (typescript-eslint).
- Strict compiler checks.
A rule below that a lint rule partly covers says what the lint rule does not find.
Where each rule comes from: `SOURCES-code-rules.md`.
Rule IDs are `TS1` to `TS10`; severity is set as in the core.
Where a core rule and a supplement rule both fit one finding, cite the supplement rule.

1. **A type assertion or `!` has a runtime check or a stated reason.**
   Check each `as T`, `as unknown as T`, and non-null `x!`.
   An assertion tells the compiler to stop checking the value, and checks nothing at runtime.
   An object literal is annotated (`: User`), not asserted (`as User`), so a renamed field is an error.
   Fail: `const name = (response as User).name`.
   Pass: ``if (!isUser(response)) throw new Error(`Unexpected response from ${url}: not a User`); const name = response.name``.
   Pass: `// init() sets conn before any query runs.` then `conn!.query(sql)`.
   Important where the assertion covers data from outside the program, such as parsed JSON; otherwise Minor.
   A linter finds a redundant assertion, but not whether the reason is sound.
2. **A value of unknown type is `unknown`, not `any`.**
   Check each new `any`, including a callback typed `() => any` whose result is ignored.
   Use `unknown` and narrow it, a specific type, or `void` for an ignored result.
   A suppression of the `any` lint rule states why.
   The lint rule finds each `any`; this rule checks what replaces it and the reason for a suppression.
   Fail: `function parse(text: string): any`.
   Pass: `function parse(text: string): unknown`, narrowed by the caller.
   Important where `any` carries outside input into code that uses it unchecked; otherwise Minor.
   `any` turns off checking for everything it touches.
3. **A named function is passed as a callback only if its extra parameters are safe.**
   A higher-order function passes more arguments than a caller expects, such as the array index.
   The compiler accepts a function with optional parameters.
   Fail: `["1", "2", "3"].map(parseInt)`.
   Pass: `["1", "2", "3"].map((text) => Number(text))`.
   Important where the extra argument changes the result; otherwise Minor.
4. **Absence is added where a value is used, not in a type alias.**
   Check each `type` alias that includes `| null` or `| undefined`.
   Fail: `type Reply = Latte | Americano | undefined`.
   Pass: `type Reply = Latte | Americano`, and `function get(): Reply | undefined`.
   Minor.
   A nullable alias lets absence pass through many layers before any code handles it.
5. **An overload set is needed, and its order is specific first.**
   Check whether one signature with an optional parameter or a union can replace the set.
   Check whether a general overload stands before a specific one.
   Fail: `f(x: string): R; f(x: number): R`, and `f(x: unknown): string; f(x: string): number`.
   Pass: `f(x: string | number): R`, and the specific overload first.
   Important where the order makes an overload unreachable; otherwise Minor.
   TypeScript picks the first overload that matches.
   A lint rule finds some sets that one signature could replace; it does not check the order.
6. **A getter changes no state.**
   Check each `get` for writes, increments, and I/O.
   A pass-through getter that only hides a property is replaced by a plain property.
   Fail: `get nextId() { return this.id++ }`.
   Pass: the method `nextId()`.
   Important where the getter writes; otherwise Minor.
   A reader takes a property read to be safe to repeat.
7. **An export is minimal and not a mutable binding.**
   Check each new `export let`, each class that holds only static members, and, in an application, each export that no other module uses.
   A library's public API has callers outside the code, so it is not flagged.
   Fail: `export let count = 0` and `export class Util { static slug(text: string) {} }`.
   Pass: `let count = 0; export function getCount() { return count }` and `export function slug(text: string) {}`.
   Important for `export let`; otherwise Minor.
   An importer cannot tell when a mutable export changes.
8. **A type parameter appears in a parameter.**
   Check each generic function for a `<T>` used only in the return type or not at all.
   Fail: `function parse<T>(text: string): T { return JSON.parse(text) }`.
   Pass: `function parse(text: string): unknown`, narrowed by the caller.
   Important where the return-only parameter reads outside data, since it is a hidden assertion; otherwise Minor.
9. **Bracket access does not bypass `private`.**
   Check for `object["field"]` on a field declared `private`; the compiler allows it.
   Fail: `service["cache"].clear()`.
   Pass: a public method `service.clearCache()`, or widen the field's visibility on purpose.
   Minor; Important where it writes private state.
   `private` states what callers may depend on, and bracket access breaks that without a compiler error.
10. **An enum value is not used as a boolean.**
    Check each `if (value)` and `value ? a : b` where `value` is an enum.
    The first member of a numeric enum is `0`, which is falsy.
    Fail: `if (level) { log(level) }` where `Level.None = 0`.
    Pass: `if (level !== Level.None) { log(level) }`.
    Important where the first member means "none"; otherwise Minor.
    The compiler accepts it, and only the strict-boolean lint rule, where enabled, catches it.
