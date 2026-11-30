import { useState } from "preact/hooks";
import { Button } from "../../parts/Button.tsx";
import type { Part, Todo } from "../chat/parts.ts";

interface Props {
  readonly todos: readonly Todo[];
  readonly parts: readonly Part[];
  readonly busy: boolean;
  readonly onAdd: (text: string, part: string | null) => void;
  readonly onDone: (todo: string, done: boolean) => void;
}
// What is to do and is neither a part nor a plan: one line each, with the part it belongs to
// where it has one. Open ones first.
export function Todos({ todos, parts, busy, onAdd, onDone }: Props) {
  const [text, setText] = useState("");
  const [part, setPart] = useState("");
  const names = new Map(parts.map((each) => [each.id, each.name]));
  const sorted = [...todos].sort((a, b) => Number(a.done) - Number(b.done));
  return (
    <section class="todos">
      <h2 class="label">To-dos</h2>
      {todos.length === 0 && (
        <p class="meta">No to-dos yet. Add one for anything too small for a plan.</p>
      )}
      <ul>
        {sorted.map((todo) => (
          <li key={todo.id} data-done={todo.done ? "" : undefined}>
            <label class="check">
              <input
                type="checkbox"
                checked={todo.done}
                disabled={busy}
                onChange={(event) => onDone(todo.id, event.currentTarget.checked)}
              />
              <span>{todo.text}</span>
            </label>
            {todo.part !== null && names.has(todo.part) && (
              <span class="tag">{names.get(todo.part)}</span>
            )}
          </li>
        ))}
      </ul>
      <form
        class="todo-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim() === "") return;
          onAdd(text, part === "" ? null : part);
          setText("");
        }}
      >
        <input
          aria-label="New to-do"
          placeholder="Add a to-do…"
          value={text}
          onInput={(event) => setText(event.currentTarget.value)}
        />
        <select
          aria-label="Part"
          value={part}
          onChange={(event) => setPart(event.currentTarget.value)}
        >
          <option value="">No part</option>
          {parts.map((each) => (
            <option key={each.id} value={each.id}>
              {each.name}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={busy || text.trim() === ""}>
          Add the to-do
        </Button>
      </form>
    </section>
  );
}
