/** Lets `max` tasks run at once; the others wait their turn. */
export function semaphore(max: number) {
  let free = max;
  const waiting: (() => void)[] = [];

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (free > 0) {
      free--;
    } else {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }

    try {
      return await task();
    } finally {
      const next = waiting.shift();

      if (next) {
        next();
      } else {
        free++;
      }
    }
  };
}
