import {base64ToUtf8} from '../base64';
import type {HostMessage, SandboxMessage} from '../protocol';

declare const __WORKER_SOURCE__: string;

interface NativeBridge {
  postMessage: (message: string) => void;
}

const nativeBridge = (window as unknown as {ReactNativeWebView: NativeBridge})
  .ReactNativeWebView;

const send = (message: SandboxMessage): void => {
  try {
    nativeBridge.postMessage(JSON.stringify(message));
  } catch {}
};

interface ActiveInvoke {
  worker: Worker;
  timer: number;
}

const active = new Map<string, ActiveInvoke>();
let workerUrl = '';

const getWorkerUrl = (): string => {
  if (!workerUrl) {
    const blob = new Blob([__WORKER_SOURCE__], {type: 'application/javascript'});
    workerUrl = URL.createObjectURL(blob);
  }
  return workerUrl;
};

let warmWorker: Worker | null = null;
const spawnWorker = (): Worker => new Worker(getWorkerUrl());

const prewarmWorker = (): void => {
  if (warmWorker) return;
  try {
    warmWorker = spawnWorker();
  } catch {
    warmWorker = null;
  }
};

const takeWorker = (): Worker => {
  const w = warmWorker ?? spawnWorker();
  warmWorker = null;
  prewarmWorker();
  return w;
};

const cleanup = (token: string): void => {
  const entry = active.get(token);
  if (!entry) return;
  active.delete(token);
  clearTimeout(entry.timer);
  try {
    entry.worker.terminate();
  } catch {}
};

const handleInvoke = (message: Extract<HostMessage, {type: 'invoke'}>): void => {
  const {token} = message;
  if (active.has(token)) return;
  let worker: Worker;
  try {
    worker = takeWorker();
  } catch (error) {
    send({
      type: 'result',
      token,
      error: `Sandbox worker unavailable: ${error instanceof Error ? error.message : String(error)}`,
    });
    return;
  }

  const timer = setTimeout(() => {
    cleanup(token);
    send({type: 'result', token, error: 'Provider execution timed out'});
  }, message.timeoutMs) as unknown as number;

  active.set(token, {worker, timer});

  worker.onmessage = (event: MessageEvent<SandboxMessage>) => {
    const payload = event.data;
    if (!payload || !('type' in payload)) return;
    if (payload.type === 'rpc' || payload.type === 'log') {
      send(payload);
      return;
    }
    if (payload.type === 'result') {
      send(payload);
      cleanup(token);
    }
  };

  worker.onerror = event => {
    send({
      type: 'result',
      token,
      error: event.message || 'Provider execution failed',
    });
    cleanup(token);
  };

  worker.postMessage(message);
};

const handleHostMessage = (message: HostMessage): void => {
  if (!message || typeof message !== 'object') return;
  if (message.type === 'invoke') return handleInvoke(message);
  if (message.type === 'cancel') return cleanup(message.token);
  if (message.type === 'rpc-result') {
    const entry = active.get(message.token);
    if (entry) entry.worker.postMessage(message);
  }
};

(window as unknown as Record<string, unknown>).__sandboxReceive = (encodedOrJson: string) => {
  try {
    const trimmed = encodedOrJson.trimStart();
    const json = trimmed.startsWith('{') ? encodedOrJson : base64ToUtf8(encodedOrJson);
    handleHostMessage(JSON.parse(json) as HostMessage);
  } catch (error) {
    send({
      type: 'log',
      level: 'error',
      message: `Malformed host frame: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
};

prewarmWorker();
send({type: 'ready'});
