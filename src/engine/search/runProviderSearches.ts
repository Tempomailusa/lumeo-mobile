import {useWafStore} from '../sandbox/wafResolver';

export type ProviderSearchOutcome<T> = {posts: T[]} | {error: string};

/**
 * Searches installed providers two at a time with per-provider deadlines so slow
 * or failing sources never block fast providers from appearing immediately.
 */
export const runProviderSearches = async <P, T>({
  providers,
  concurrency = 2,
  timeoutMs = 25_000,
  signal,
  search,
  onSettled,
}: {
  providers: P[];
  concurrency?: number;
  timeoutMs?: number;
  signal: AbortSignal;
  search: (provider: P, signal: AbortSignal) => Promise<T[]>;
  onSettled: (provider: P, outcome: ProviderSearchOutcome<T>) => void;
}): Promise<void> => {
  const queue = providers.map(provider => ({
    provider,
    controller: new AbortController(),
  }));

  const run = async ({provider, controller}: {provider: P; controller: AbortController}) => {
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let remainingMs = timeoutMs;
    let runningSince: number | undefined;

    const expire = () => {
      timedOut = true;
      controller.abort();
    };
    const pauseDeadline = () => {
      if (runningSince === undefined) return;
      remainingMs = Math.max(0, remainingMs - (Date.now() - runningSince));
      runningSince = undefined;
      if (timer) clearTimeout(timer);
      timer = undefined;
    };
    const resumeDeadline = () => {
      if (runningSince !== undefined || controller.signal.aborted) return;
      runningSince = Date.now();
      timer = setTimeout(expire, remainingMs);
    };
    const updateDeadline = () => {
      const wafOpen = Boolean(useWafStore.getState().current);
      if (wafOpen) pauseDeadline();
      else resumeDeadline();
    };

    const unsubscribeWaf = useWafStore.subscribe(updateDeadline);
    updateDeadline();

    const stop = () => controller.abort();
    signal.addEventListener('abort', stop);

    let onAbort: () => void = () => {};
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(new Error('Aborted'));
      controller.signal.addEventListener('abort', onAbort, {once: true});
    });
    if (signal.aborted) stop();

    try {
      const outcome = await Promise.race([
        Promise.resolve().then(() => {
          if (controller.signal.aborted) throw new Error('Aborted');
          return search(provider, controller.signal);
        }),
        aborted,
      ]).then(
        (posts): ProviderSearchOutcome<T> => ({posts: Array.isArray(posts) ? posts : []}),
        (error: any): ProviderSearchOutcome<T> => ({
          error: timedOut ? 'Timed out' : error?.message || 'Failed to search',
        }),
      );
      if (!signal.aborted) onSettled(provider, outcome);
    } finally {
      if (timer) clearTimeout(timer);
      unsubscribeWaf();
      signal.removeEventListener('abort', stop);
      controller.signal.removeEventListener('abort', onAbort);
    }
  };

  const next = async (): Promise<void> => {
    const job = queue.shift();
    if (!job || signal.aborted) return;
    await run(job);
    return next();
  };

  await Promise.all(Array.from({length: Math.max(1, concurrency)}, next));
};
