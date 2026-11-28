import {
  MAX_MODULE_SIZE,
  SANDBOX_INVOKE_TIMEOUT_MS,
  type HostMessage,
  type SandboxMessage,
} from './protocol';
import {utf8ToBase64} from './base64';
import {handleProviderRpc} from './providerRpc';

type Injector = (script: string) => void;

interface PendingInvoke {
  providerValue: string;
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
  private readonly queue: HostMessage[] = [];
  private readonly pending = new Map<string, PendingInvoke>();
  private reloadRequester: (() => void) | null = null;

  register(injector: Injector, requestReload: () => void): void {
    this.injector = injector;
    this.reloadRequester = requestReload;
  }

  unregister(): void {
    this.injector = null;
    this.ready = false;
    this.queue.length = 0;
    for (const [token, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.signal?.removeEventListener?.('abort', entry.onAbort as never);
      entry.reject(new Error('Provider sandbox was torn down'));
      this.pending.delete(token);
    }
  }

  handleReload(): void {
    this.ready = false;
  }

  private post(message: HostMessage): void {
    if (!this.injector || !this.ready) {
      this.queue.push(message);
      return;
    }
    const encoded = utf8ToBase64(JSON.stringify(message));
    this.injector(`window.__sandboxReceive("${encoded}");true;`);
  }

  private flush(): void {
    if (!this.ready) return;
    while (this.queue.length > 0 && this.injector) {
      const msg = this.queue.shift();
      if (msg) this.post(msg);
    }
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
      handleProviderRpc(entry.providerValue, msg.operation, msg.args)
        .then(result => {
          this.post({type: 'rpc-result', token: msg.token, id: msg.id, result});
        })
        .catch(err => {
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
      clearTimeout(entry.timer);
      entry.signal?.removeEventListener?.('abort', entry.onAbort as never);
      if (msg.state && onStateSaved) onStateSaved(entry.providerValue, msg.state);
      if (msg.error) entry.reject(new Error(msg.error));
      else entry.resolve(msg.result);
    }
  }

  invoke<T>(params: {
    providerValue: string;
    moduleCode: string;
    exportName?: string;
    args?: Record<string, unknown>;
    state?: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<T> {
    const {providerValue, moduleCode, exportName, args, state = {}, signal} = params;
    if (signal?.aborted) {
      return Promise.reject(new Error('Provider request aborted'));
    }
    if (moduleCode.length > MAX_MODULE_SIZE) {
      return Promise.reject(new Error('Provider module exceeds size limit'));
    }
    const token = randomToken();

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const current = this.pending.get(token);
        if (!current) return;
        this.pending.delete(token);
        current.signal?.removeEventListener?.('abort', current.onAbort as never);
        this.post({type: 'cancel', token});
        this.reloadRequester?.();
        reject(new Error('Provider execution timed out'));
      }, SANDBOX_INVOKE_TIMEOUT_MS);

      const onAbort = () => {
        const current = this.pending.get(token);
        if (!current) return;
        this.pending.delete(token);
        clearTimeout(current.timer);
        this.post({type: 'cancel', token});
        reject(new Error('Provider request aborted'));
      };
      signal?.addEventListener?.('abort', onAbort, {once: true});

      this.pending.set(token, {
        providerValue,
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
        onAbort,
        signal,
      });

      this.post({
        type: 'invoke',
        token,
        moduleCode,
        exportName,
        args,
        state,
        timeoutMs: SANDBOX_INVOKE_TIMEOUT_MS,
      });
    });
  }
}

let onStateSaved:
  | ((providerValue: string, state: Record<string, unknown>) => void)
  | null = null;

export const setSandboxStateHandler = (
  handler: (providerValue: string, state: Record<string, unknown>) => void,
): void => {
  onStateSaved = handler;
};

export const sandboxBridge = new SandboxBridge();
