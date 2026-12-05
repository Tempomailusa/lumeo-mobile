import {NativeModules} from 'react-native';

const mockMemory = new Map<string, string | number | boolean>();
const callOrder: string[] = [];

jest.mock('react-native', () => ({
  Platform: {OS: 'android'},
  ToastAndroid: {show: jest.fn(), SHORT: 0, LONG: 1},
  NativeModules: {
    WarpModule: {
      startWarp: jest.fn(async () => {
        callOrder.push('startWarp');
        return {running: true, port: 41001, transport: 'HTTP/3'};
      }),
      stopWarp: jest.fn(async () => {
        callOrder.push('stopWarp');
        return {running: false};
      }),
      getStatus: jest.fn(async () => ({running: false})),
    },
    ByeDpiModule: {
      startByeDpi: jest.fn(async () => {
        callOrder.push('startByeDpi');
        return {running: true, port: 41002};
      }),
      stopByeDpi: jest.fn(async () => {
        callOrder.push('stopByeDpi');
        return {running: false};
      }),
      getStatus: jest.fn(async () => ({running: false})),
    },
    DohModule: {
      setEnabled: jest.fn(async () => {
        callOrder.push('dohEnabled');
        return true;
      }),
      setProvider: jest.fn(async () => {
        callOrder.push('dohProvider');
        return 'Cloudflare';
      }),
    },
  },
}));

jest.mock('react-native-mmkv-storage', () => ({
  MMKVLoader: jest.fn().mockImplementation(() => ({
    withInstanceID: (id: string) => ({
      initialize: () => ({
        getString: (k: string) => {
          const v = mockMemory.get(`${id}:${k}`);
          return typeof v === 'string' ? v : null;
        },
        setString: (k: string, v: string) => mockMemory.set(`${id}:${k}`, v),
        getBool: (k: string) => {
          const v = mockMemory.get(`${id}:${k}`);
          return typeof v === 'boolean' ? v : null;
        },
        setBool: (k: string, v: boolean) => mockMemory.set(`${id}:${k}`, v),
        getInt: (k: string) => {
          const v = mockMemory.get(`${id}:${k}`);
          return typeof v === 'number' ? v : null;
        },
        setInt: (k: string, v: number) => mockMemory.set(`${id}:${k}`, v),
        removeItem: (k: string) => mockMemory.delete(`${id}:${k}`),
        clearStore: () => mockMemory.clear(),
      }),
    }),
  })),
}));

import {settingsStorage} from '../../storage/settingsStore';
import {initializeNetworkStack} from '../networkReady';
import {toggleWarp} from '../warpService';
import {restartByeDpi} from '../byeDpiService';
import {DomainRateLimiter} from '../../sandbox/rateLimiter';

describe('network stack coordination & rate limiter parity', () => {
  beforeEach(() => {
    mockMemory.clear();
    callOrder.length = 0;
    jest.clearAllMocks();
  });

  it('initializes DoH before starting ByeDPI on default boot without starting WARP', async () => {
    await initializeNetworkStack();
    expect(callOrder).toEqual([
      'dohEnabled',
      'dohProvider',
      'stopWarp',
      'startByeDpi',
    ]);
  });

  it('serializes WARP enable so ByeDPI stops first and rolls back storage on error', async () => {
    await expect(toggleWarp(true)).resolves.toMatchObject({
      running: true,
      transport: 'HTTP/3',
    });
    expect(callOrder.slice(-2)).toEqual(['stopByeDpi', 'startWarp']);
    expect(settingsStorage.isWarpEnabled()).toBe(true);
    expect(settingsStorage.isByeDpiEnabled()).toBe(false);

    (NativeModules.WarpModule.startWarp as jest.Mock).mockRejectedValueOnce(
      new Error('WARP_TUNNEL_FAILED'),
    );
    await expect(toggleWarp(true)).rejects.toThrow('WARP_TUNNEL_FAILED');
    expect(settingsStorage.isWarpEnabled()).toBe(false);
  });

  it('restarts ByeDPI instead of returning stale process handle when updating args', async () => {
    await restartByeDpi('--disorder 1 --auto=torst');
    expect(callOrder).toEqual(['stopByeDpi', 'startByeDpi']);
    expect(NativeModules.ByeDpiModule.startByeDpi).toHaveBeenCalledWith(
      '--disorder 1 --auto=torst',
    );
  });

  it('aborts queued rate limiter acquires cleanly when provider AbortSignal fires', async () => {
    const limiter = new DomainRateLimiter({
      requestsPerSecond: 1,
      burst: 1,
      maxConcurrentPerHost: 1,
      maxConcurrentTotal: 1,
      maxQueueWaitMs: 5000,
    });
    const releaseFirst = await limiter.acquire('cdn.example.com');
    const controller = new AbortController();
    const queued = limiter.acquire('cdn.example.com', controller.signal);
    controller.abort();
    await expect(queued).rejects.toThrow('Provider request aborted');
    releaseFirst();
  });
});
