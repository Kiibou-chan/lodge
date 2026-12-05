export function pollDelay(read: Promise<unknown>, interval: number): Promise<number> {
  const delay = () => interval;
  return read.then(delay, delay);
}
