# Rules for reviewing Python code

This supplement holds what `code-rules.md` cannot say for every language.
It applies as `code-rules.md` says for supplements.
The tools are Black or `ruff format`, Ruff or pylint or flake8, and mypy or pyright.
Left out because a tool enforces them:
- Formatting and line length (Black or `ruff format`).
- A bare `except`, `== None`, `type(x) ==`, an assigned lambda, and `raise` without `from` (Ruff, pylint, or flake8).
- Type annotations (mypy or pyright).
A rule below that a lint rule partly covers says what the lint rule does not find.
Where each rule comes from: `SOURCES-code-rules.md`.
Rule IDs are `PY1` to `PY10`; severity is set as in the core.
Where a core rule and a supplement rule both fit one finding, cite the supplement rule.

1. **A `try` block holds only the call that can raise, and a handler catches only what the code can handle.**
   Check the size of each `try` body and the exception class of each `except`.
   Code that cannot raise the caught error goes in `else` or after the block.
   A broad `except Exception` belongs only where it re-raises or at a boundary that logs and keeps running.
   Fail: `try: return render(cfg[key])` with `except KeyError: return default`, which also catches a `KeyError` inside `render`.
   Pass: `try: value = cfg[key]`, `except KeyError: return default`, then `return render(value)`.
   Fail: `except Exception: pass`.
   Important where a broad handler discards the error; otherwise Minor.
   A handler wider than its cause hides a real error.
2. **A default argument is immutable and is not evaluated at definition time.**
   Check each default for a list, dict, or set, a call such as `time.time()`, and `x = x or []` in the body.
   A linter finds a literal list or dict default, and a call in a default, where those rules are enabled; it does not find `x or []`.
   Fail: `def add(item, seen=[])`, `def stamp(at=time.time())`, and `items = items or []`.
   Pass: `def add(item, seen=None)` that builds the list inside, and `if items is None: items = []`.
   Important.
   The default runs once, so the value is shared between calls or frozen at import.
3. **A module has no mutable global state and no import-time side effects.**
   Check for a module-level cache, registry, or connection that functions change, a `global` statement, and top-level calls that do I/O.
   Fail: `_conn = None` and `def get(): global _conn; _conn = _conn or connect(); return _conn`.
   Pass: the caller creates the connection and passes it in; the module top level only defines names.
   Important where importing the module does I/O or changes shared state; otherwise Minor.
   A reader and a test cannot predict what an import does.
4. **`assert` does not validate input.**
   Python can run with assertions off, which removes every `assert`.
   Fail: `assert amount > 0` at the top of a public function.
   Pass: `if amount <= 0: raise ValueError(f"amount must be positive, got {amount}")`.
   Important in production code; an `assert` in a test is correct.
   An `assert` that is stripped lets bad input through unseen.
5. **A truthiness test is used only where `None`, zero, and empty mean the same.**
   Check each `if x:` and `x or default` whose value can be `0`, `""`, or an empty container as a valid input.
   A default argument rebuilt with `or` belongs to PY2.
   Fail: `if timeout: wait(timeout)`, where `0` is a valid timeout.
   Pass: `if timeout is not None: wait(timeout)`.
   Important where a valid `0` or empty value is treated as missing; otherwise Minor.
   A valid `0` or empty value then reads as missing.
6. **A property is cheap and adds something over a plain attribute.**
   Check each `@property` and each `get_x` or `set_x` method.
   A property that only returns `self._x` and has a plain setter is a plain attribute.
   A property that does I/O, blocks, or changes state is a method.
   Fail: `@property def name(self): return self._name`, and `@property def body(self): return open(self.path).read()`.
   Pass: `self.name = name`, and the method `read_body()`.
   Important where the property does I/O or changes state; otherwise Minor.
   A reader takes a property read to be cheap and safe to repeat.
7. **A resource has an owner that releases it on every path.**
   Check each file, socket, lock, and connection opened in the change.
   A linter finds `open()` without `with`; it does not find a custom resource.
   Fail: `conn = connect(); rows = conn.query(sql); conn.close()`, which leaks when `query` raises.
   Pass: `with connect() as conn: rows = conn.query(sql)`.
   Important.
   An exception skips the release call and leaks the resource.
8. **A comprehension has one `for` and at most one `if`.**
   Fail: `[(x, y) for x in range(10) for y in range(5) if x * y > 10]`.
   Pass: a nested loop that appends to a list.
   Minor.
   The comprehension form saves lines and costs a reader more than it saves.
9. **A docstring matches what the function does.**
   Check each changed docstring against its code: each argument, the return value, each side effect, and each exception the interface can raise.
   The project's documentation rules cover the prose of a docstring; this rule checks the docstring against the code.
   Fail: `"""Save r."""` on a function that truncates the file and can raise `OSError`.
   Pass: a docstring that says the file is replaced and that `OSError` is raised if it cannot be opened.
   Important where the docstring is false or omits a side effect such as mutating an argument; otherwise Minor.
   A caller writes the call from the docstring alone.
10. **A metaclass, string-named attribute access, or `exec` has a reason a plain class or function cannot meet.**
    Check each `metaclass=`, `getattr` or `setattr` with a computed name, `exec`, `eval`, and edit of `sys.modules`.
    Fail: a metaclass whose only job is to register each subclass.
    Pass: an explicit `register(Foo)` call.
    Minor; Important where the dynamic lookup turns a typo into a silent default.
    Such code is hard to read, to search, and to check with a type checker.
