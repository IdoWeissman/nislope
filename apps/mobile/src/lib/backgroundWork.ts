let running = 0;

/** Runs a task that works with no screen (a Wallet payment, a confirmation button) and counts it. */
export async function backgroundWork<T>(task: () => Promise<T>): Promise<T> {
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
  }
}

/** Whether such a task is running: restarting the JavaScript now would cut it off. */
export const isBackgroundWorkRunning = () => running > 0;
