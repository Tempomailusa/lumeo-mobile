import {getDomain} from 'tldts';

export interface RateLimitOptions {
  requestsPerSecond: number;
  burst: number;
  maxConcurrentPerHost: number;
  maxConcurrentTotal: number;
  maxQueueWaitMs: number;
  maxQueuedPerHost: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitOptions = {
  requestsPerSecond: 20,
  burst: 30,
  maxConcurrentPerHost: 12,
  maxConcurrentTotal: 48,
  maxQueueWaitMs: 20_000,
  maxQueuedPerHost: 64,
};

interface HostState {
  tokens: number;
  lastRefillAt: number;
  active: number;
  queue: Array<() => void>;
}

export class DomainRateLimiter {
  private readonly options: RateLimitOptions;
  private readonly hosts = new Map<string, HostState>();
  private totalActive = 0;
  private pumpScheduled = false;

  constructor(options: Partial<RateLimitOptions> = {}) {
    this.options = {...DEFAULT_RATE_LIMIT, ...options};
  }

  private getBucketKey(host: string): string {
    const normalized = host.toLowerCase();
    return getDomain(normalized, {allowPrivateDomains: true}) ?? normalized;
  }

  private getHost(host: string): HostState {
    let state = this.hosts.get(host);
    if (!state) {
      state = {
        tokens: this.options.burst,
        lastRefillAt: Date.now(),
        active: 0,
        queue: [],
      };
      this.hosts.set(host, state);
    }
    return state;
  }

  private refill(state: HostState, now: number): void {
    const elapsed = now - state.lastRefillAt;
    if (elapsed <= 0) return;
    const gained = (elapsed / 1000) * this.options.requestsPerSecond;
    if (gained <= 0) return;
    state.tokens = Math.min(this.options.burst, state.tokens + gained);
    state.lastRefillAt = now;
  }

  private canStart(state: HostState): boolean {
    return (
      state.tokens >= 1 &&
      state.active < this.options.maxConcurrentPerHost &&
      this.totalActive < this.options.maxConcurrentTotal
    );
  }

  private pump(): void {
    let progressed = false;
    for (const state of this.hosts.values()) {
      this.refill(state, Date.now());
      while (state.queue.length > 0 && this.canStart(state)) {
        const release = state.queue.shift();
        if (release) {
          state.tokens = Math.max(0, state.tokens - 1);
          state.active += 1;
          this.totalActive += 1;
          release();
          progressed = true;
        }
      }
    }
    this.schedulePump(progressed);
  }

  private schedulePump(force = false): void {
    if (this.pumpScheduled) return;
    const hasWaiters = Array.from(this.hosts.values()).some(s => s.queue.length > 0);
    if (!hasWaiters && !force) return;
    if (!hasWaiters) return;
    this.pumpScheduled = true;
    const delay = Math.max(50, Math.ceil(1000 / this.options.requestsPerSecond));
    setTimeout(() => {
      this.pumpScheduled = false;
      this.pump();
    }, delay);
  }

  async acquire(host: string, signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) {
      throw new Error('Provider request aborted');
    }
    const key = this.getBucketKey(host);
    const state = this.getHost(key);
    this.refill(state, Date.now());
    let reservedByPump = false;

    if (!this.canStart(state)) {
      if (state.queue.length >= this.options.maxQueuedPerHost) {
        throw new Error(`Too many pending requests for ${key}`);
      }
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const onAbort = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const idx = state.queue.indexOf(release);
          if (idx >= 0) state.queue.splice(idx, 1);
          reject(new Error('Provider request aborted'));
        };
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', onAbort);
          const idx = state.queue.indexOf(release);
          if (idx >= 0) state.queue.splice(idx, 1);
          reject(new Error(`Rate limit wait exceeded for ${key}`));
        }, this.options.maxQueueWaitMs);

        function release() {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          signal?.removeEventListener('abort', onAbort);
          resolve();
        }
        signal?.addEventListener('abort', onAbort, {once: true});
        state.queue.push(release);
        this.schedulePump(true);
      });
      reservedByPump = true;
    }

    if (!reservedByPump) {
      state.tokens = Math.max(0, state.tokens - 1);
      state.active += 1;
      this.totalActive += 1;
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      state.active = Math.max(0, state.active - 1);
      this.totalActive = Math.max(0, this.totalActive - 1);
      this.schedulePump(true);
    };
  }
}

export const providerRateLimiter = new DomainRateLimiter();
