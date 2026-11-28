// Items pushed by one side and read in order by one reader.
export class Queue<T> {
  private readonly items: T[] = [];
  private readonly waiting: ((step: IteratorResult<T, undefined>) => void)[] = [];
  private ended = false;
  push(item: T): void {
    if (this.ended) return;
    const wait = this.waiting.shift();
    if (wait) wait({ value: item, done: false });
    else this.items.push(item);
  }
  end(): void {
    this.ended = true;
    for (const wait of this.waiting.splice(0)) wait({ value: undefined, done: true });
  }
  async *read(): AsyncIterable<T> {
    for (;;) {
      if (this.items.length > 0) yield this.items.shift() as T;
      else if (this.ended) return;
      else {
        const step = await new Promise<IteratorResult<T, undefined>>((resolve) =>
          this.waiting.push(resolve),
        );
        if (step.done) return;
        yield step.value;
      }
    }
  }
}
