// What the marks of the lanes mean, in one line.
export function Legend() {
  return (
    <ul class="lane-legend" aria-label="What the marks mean">
      <li>
        <span class="swatch lane-work" /> Working
      </li>
      <li>
        <span class="swatch lane-author" /> Waits for you
      </li>
      <li>
        <span class="swatch lane-session" /> Waits for another session
      </li>
      <li>
        <span class="swatch key-dot" /> A check
      </li>
      <li>
        <span class="swatch key-now" /> Now
      </li>
    </ul>
  );
}
