/**
 * Requests about the same thing, sent in the order they were made. Quick taps
 * (like, unlike; 3 stars, then 4) otherwise go out together and can reach the
 * server in either order, leaving it holding an earlier choice than the screen
 * shows. Each waits for the one before it with the same key, whether that
 * succeeded or not.
 */

const queues = new Map<string, Promise<unknown>>();

export function inOrder<T>(key: string, task: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(task, task);
  const tail = run.catch(() => {});
  queues.set(key, tail);
  // Forget the key once nothing more is waiting on it.
  void tail.then(() => {
    if (queues.get(key) === tail) queues.delete(key);
  });
  return run;
}
