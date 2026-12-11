// Lightweight UI interaction gate matching Vega's idleWork coordinator.
// Native transitions and scroll gestures pause background jobs so animations never stutter.
const interactions = new Set<string>();

type Job = {
  run: (signal: AbortSignal) => void | Promise<void>;
  controller: AbortController;
  foreground: boolean;
};

const jobs: Job[] = [];
let scheduled = false;
let running = false;
let foregroundRunning = false;

const pump = () => {
  if (scheduled || interactions.size > 0 || jobs.length === 0) return;
  const canRun = (job: Job) => (job.foreground ? !foregroundRunning : !running);
  if (!jobs.some(canRun)) return;

  scheduled = true;
  const start = () => {
    scheduled = false;
    if (interactions.size > 0) return;
    let index = jobs.findIndex(job => job.foreground && canRun(job));
    if (index < 0) index = jobs.findIndex(canRun);
    const job = index < 0 ? undefined : jobs.splice(index, 1)[0];
    if (!job) return;
    if (job.controller.signal.aborted) {
      pump();
      return;
    }

    if (job.foreground) foregroundRunning = true;
    else running = true;

    Promise.resolve()
      .then(() => {
        if (!job.controller.signal.aborted) {
          return job.run(job.controller.signal);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (job.foreground) foregroundRunning = false;
        else running = false;
        pump();
      });

    pump();
  };

  const idleCallback = (
    globalThis as typeof globalThis & {
      requestIdleCallback?: (callback: () => void) => number;
    }
  ).requestIdleCallback;

  if (idleCallback) {
    idleCallback(start);
  } else {
    setTimeout(start, 24);
  }
};

const interactionTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const beginUIInteraction = (key: string): void => {
  const prev = interactionTimers.get(key);
  if (prev) clearTimeout(prev);
  interactions.add(key);
  // Safety release if transitionEnd is skipped (e.g. navigation.replace / cancelled swipe)
  const timer = setTimeout(() => {
    interactionTimers.delete(key);
    if (interactions.delete(key)) {
      pump();
    }
  }, 1200);
  interactionTimers.set(key, timer);
};

export const endUIInteraction = (key: string): void => {
  const prev = interactionTimers.get(key);
  if (prev) {
    clearTimeout(prev);
    interactionTimers.delete(key);
  }
  interactions.delete(key);
  pump();
};

export const scheduleWhenIdle = (
  run: Job['run'],
  delayMs = 0,
  foreground = false,
): (() => void) => {
  const job: Job = {run, controller: new AbortController(), foreground};
  const enqueue = () => {
    if (!job.controller.signal.aborted) {
      jobs.push(job);
      pump();
    }
  };
  const timer = delayMs > 0 ? setTimeout(enqueue, delayMs) : undefined;
  if (delayMs <= 0) enqueue();
  return () => {
    if (timer) clearTimeout(timer);
    job.controller.abort();
    const index = jobs.indexOf(job);
    if (index >= 0) jobs.splice(index, 1);
    pump();
  };
};

export const navigationWorkListeners = {
  transitionStart: (event: {target?: string}) => {
    beginUIInteraction(`navigation:${event.target || 'stack'}`);
  },
  transitionEnd: (event: {target?: string}) => {
    endUIInteraction(`navigation:${event.target || 'stack'}`);
  },
};
