import {
  MAX_MODULE_SIZE,
  SANDBOX_INVOKE_TIMEOUT_MS,
  type HostMessage,
  type SandboxMessage,
} from './protocol';
import {providerAuthor} from '../providers/providerScope';
import {handleProviderRpc} from './providerRpc';

type Injector = (script: string) => void;

interface PendingInvoke {
  providerValue: string;
  author: string;
  priority: 'high' | 'normal';
  controller: AbortController;
  started: boolean;
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  onAbort?: () => void;
  signal?: AbortSignal;
}

const randomToken = (): string => {
  let token = '';
  for (let i = 0; i < 4; i++) token += Math.random().toString(36).slice(2, 10);
  return token;
};

class SandboxBridge {
  private injector: Injector | null = null;
  private ready = false;
  private activeInvokes = 0;
  private activeNormalInvokes = 0;
  private readonly maxActiveInvokes = 4;
  private readonly maxActiveNormal = 2;
  private readonly queue: HostMessage[] = [];
  private readonly invokeQueue: Array<Extract<HostMessage, {type: 'invoke'}>> = [];
  private readonly pending = new Map<string, PendingInvoke>();
  private reloadRequester: (() => void) | null = null;

  register(injector: Injector, requestReload: () => void): void {
    this.injector = injector;
    this.reloadRequester = requestReload;
  }

  unregister(): void {
    this.injector = null;
    this.ready = false;
    this.activeInvokes = 0;
    this.activeNormalInvokes = 0;
    this.queue.length = 0;
    this.invokeQueue.length = 0;
    for (const [token, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.signal?.removeEventListener?.('abort', entry.onAbort as never);
      entry.controller.abort();
      entry.reject(new Error('Provider sandbox was torn down'));
      this.pending.delete(token);
    }
  }

  handleReload(): void {
    this.ready = false;
    this.activeInvokes = 0;
    this.activeNormalInvokes = 0;
    // Re-reject stale in-flight calls on WebView crash/reload so callers don't hang
    for (const [token, entry] of this.pending) {
      if (entry.started) {
        this.pending.delete(token);
        clearTimeout(entry.timer);
        entry.signal?.removeEventListener?.('abort', entry.onAbort as never);
        entry.controller.abort();
        entry.reject(new Error('Provider sandbox reloaded'));
      }
    }
  }

  private post(message: HostMessage): void {
    if (!this.injector || !this.ready) {
      this.queue.push(message);
      return;
    }
    // Pass JSON string directly instead of Base64 encoding multi-hundred-KB HTML payloads on Hermes.
    const frame = JSON.stringify(message)
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    this.injector(`window.__sandboxReceive(${JSON.stringify(frame)});true;`);
  }

  private releaseSlot(entry: PendingInvoke): void {
    if (!entry.started) return;
    if (this.activeInvokes > 0) this.activeInvokes--;
    if (entry.priority === 'normal' && this.activeNormalInvokes > 0) {
      this.activeNormalInvokes--;
    }
  }

  private drainInvokeQueue(): void {
    if (!this.ready || !this.injector) return;
    let i = 0;
    while (this.activeInvokes < this.maxActiveInvokes && i < this.invokeQueue.length) {
      const msg = this.invokeQueue[i];
      const entry = this.pending.get(msg.token);
      if (!entry) {
        this.invokeQueue.splice(i, 1);
        continue;
      }
      if (entry.priority === 'normal' && this.activeNormalInvokes >= this.maxActiveNormal) {
        i++;
        continue;
      }
      this.invokeQueue.splice(i, 1);
      entry.started = true;
      this.activeInvokes++;
      if (entry.priority === 'normal') this.activeNormalInvokes++;
      this.startTimeout(msg.token, entry);
      this.post(msg);
    }
  }

  private startTimeout(token: string, entry: PendingInvoke): void {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      const current = this.pending.get(token);
      if (!current) return;
      this.pending.delete(token);
      this.releaseSlot(current);
      current.signal?.removeEventListener?.('abort', current.onAbort as never);
      current.controller.abort();
      this.post({type: 'cancel', token});
      this.drainInvokeQueue();
      current.reject(new Error('Provider execution timed out'));
    }, SANDBOX_INVOKE_TIMEOUT_MS);
  }

  private flush(): void {
    if (!this.ready) return;
    while (this.queue.length > 0 && this.injector) {
      const msg = this.queue.shift();
      if (msg) this.post(msg);
    }
    this.drainInvokeQueue();
  }

  handleMessage(rawData: string): void {
    let msg: SandboxMessage;
    try {
      msg = JSON.parse(rawData) as SandboxMessage;
    } catch {
      return;
    }

    if (msg.type === 'ready') {
      this.ready = true;
      this.flush();
      return;
    }

    if (msg.type === 'log') {
      console[msg.level]('[Lumeo Sandbox]', msg.message);
      return;
    }

    if (msg.type === 'rpc') {
      const entry = this.pending.get(msg.token);
      if (!entry) return;
      handleProviderRpc(
        entry.providerValue,
        msg.operation,
        msg.args,
        entry.author,
        entry.controller.signal,
      )
        .then(result => {
          if (this.pending.get(msg.token) !== entry) return;
          this.post({type: 'rpc-result', token: msg.token, id: msg.id, result});
        })
        .catch(err => {
          if (this.pending.get(msg.token) !== entry) return;
          this.post({
            type: 'rpc-result',
            token: msg.token,
            id: msg.id,
            error: err instanceof Error ? err.message : String(err),
          });
        });
      return;
    }

    if (msg.type === 'result') {
      const entry = this.pending.get(msg.token);
      if (!entry) return;
      this.pending.delete(msg.token);
      this.releaseSlot(entry);
      clearTimeout(entry.timer);
      entry.signal?.removeEventListener?.('abort', entry.onAbort as never);
      if (msg.state && onStateSaved) {
        onStateSaved(entry.providerValue, msg.state, entry.author);
      }
      this.drainInvokeQueue();
      if (msg.error) entry.reject(new Error(msg.error));
      else entry.resolve(msg.result);
    }
  }

  invoke<T>(params: {
    providerValue: string;
    author?: string;
    moduleCode: string;
    exportName?: string;
    args?: Record<string, unknown>;
    state?: Record<string, unknown>;
    signal?: AbortSignal;
    priority?: 'high' | 'normal';
  }): Promise<T> {
    const {
      providerValue,
      author = 'default',
      moduleCode,
      exportName,
      args,
      state = {},
      signal,
      priority = 'normal',
    } = params;
    const normalizedAuthor = providerAuthor(author);
    if (signal?.aborted) {
      return Promise.reject(new Error('Provider request aborted'));
    }
    if (moduleCode.length > MAX_MODULE_SIZE) {
      return Promise.reject(new Error('Provider module exceeds size limit'));
    }
    const token = randomToken();
    const controller = new AbortController();

    return new Promise<T>((resolve, reject) => {
      // Queued items have an idle waiting timeout; execution timeout starts on dispatch
      const timer = setTimeout(() => {
        const current = this.pending.get(token);
        if (!current) return;
        this.pending.delete(token);
        this.releaseSlot(current);
        const qIdx = this.invokeQueue.findIndex(m => m.token === token);
        if (qIdx >= 0) this.invokeQueue.splice(qIdx, 1);
        current.signal?.removeEventListener?.('abort', current.onAbort as never);
        current.controller.abort();
        if (current.started) this.post({type: 'cancel', token});
        this.drainInvokeQueue();
        reject(new Error('Provider execution timed out'));
      }, SANDBOX_INVOKE_TIMEOUT_MS);

      const onAbort = () => {
        const current = this.pending.get(token);
        if (!current) return;
        this.pending.delete(token);
        clearTimeout(current.timer);
        this.releaseSlot(current);
        const qIdx = this.invokeQueue.findIndex(m => m.token === token);
        if (qIdx >= 0) this.invokeQueue.splice(qIdx, 1);
        current.controller.abort();
        if (current.started) this.post({type: 'cancel', token});
        this.drainInvokeQueue();
        reject(new Error('Provider request aborted'));
      };
      signal?.addEventListener?.('abort', onAbort, {once: true});

      this.pending.set(token, {
        providerValue,
        author: normalizedAuthor,
        priority,
        controller,
        started: false,
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
        onAbort,
        signal,
      });

      const invokeMsg: Extract<HostMessage, {type: 'invoke'}> = {
        type: 'invoke',
        token,
        moduleCode,
        exportName,
        args,
        state,
        timeoutMs: SANDBOX_INVOKE_TIMEOUT_MS,
      };
      if (priority === 'high') {
        this.invokeQueue.unshift(invokeMsg);
      } else {
        this.invokeQueue.push(invokeMsg);
      }
      this.drainInvokeQueue();
    });
  }
}

let onStateSaved:
  | ((providerValue: string, state: Record<string, unknown>, author?: string) => void)
  | null = null;

export const setSandboxStateHandler = (
  handler: (providerValue: string, state: Record<string, unknown>, author?: string) => void,
): void => {
  onStateSaved = handler;
};

export const sandboxBridge = new SandboxBridge();
