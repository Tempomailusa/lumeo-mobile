import {NativeModules, Platform} from 'react-native';
import {settingsStorage} from '../storage/settingsStore';
import {syncDohSettings} from './dohService';

const {WarpModule, ByeDpiModule} = NativeModules;

let networkQueue: Promise<void> = Promise.resolve();
let startupPromise: Promise<void> | null = null;
let startupSettled = false;

/**
 * Serializes native proxy mutations (WARP / ByeDPI / DoH startup) so rapid
 * switches or cold-start sync never leave both proxies fighting over ports or
 * DohOkHttpFactory state.
 */
export function runWithNetworkLock<T>(task: () => Promise<T>): Promise<T> {
  const next = networkQueue.then(task, task);
  networkQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function initializeNetworkStack(): Promise<void> {
  if (startupPromise) return startupPromise;

  startupPromise = runWithNetworkLock(async () => {
    await syncDohSettings();
    if (Platform.OS !== 'android') return;

    if (settingsStorage.isWarpEnabled()) {
      settingsStorage.setByeDpiEnabled(false);
      await ByeDpiModule?.stopByeDpi?.().catch(() => {});
      await WarpModule?.startWarp?.().catch((e: unknown) => {
        console.warn('[Lumeo WARP] Startup warning:', e);
      });
    } else {
      await WarpModule?.stopWarp?.().catch(() => {});
      if (settingsStorage.isByeDpiEnabled()) {
        const args = settingsStorage.getByeDpiArgs() || '--split 1 --disorder 1 --auto=torst';
        await ByeDpiModule?.startByeDpi?.(args).catch((e: unknown) => {
          console.warn('[Lumeo ByeDPI] Startup warning:', e);
        });
      } else {
        await ByeDpiModule?.stopByeDpi?.().catch(() => {});
      }
    }
  }).finally(() => {
    startupSettled = true;
    void import('../providers/urlCache')
      .then(m => m.syncUrlsConfig(false))
      .catch(() => {});
  });

  return startupPromise;
}

/**
 * Waits for DoH + WARP/ByeDPI startup initialization before dispatching
 * provider requests on cold boot, preventing ISP DNS poisoning on launch.
 */
export async function waitForNetworkReady(timeoutMs = 3000): Promise<void> {
  if (startupSettled) return;
  const ready = startupPromise || initializeNetworkStack();
  await Promise.race([
    ready,
    new Promise<void>(resolve => setTimeout(resolve, timeoutMs)),
  ]);
}
