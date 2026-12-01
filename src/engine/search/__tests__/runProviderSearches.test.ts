jest.mock('react-native-mmkv-storage', () => ({
  MMKVLoader: jest.fn().mockImplementation(() => ({
    withInstanceID: () => ({
      initialize: () => ({
        getString: () => null,
        setString: () => {},
        getBool: () => null,
        setBool: () => {},
        getInt: () => null,
        setInt: () => {},
        removeItem: () => {},
        clearStore: () => {},
      }),
    }),
  })),
}));

import {runProviderSearches} from '../runProviderSearches';

describe('runProviderSearches', () => {
  it('streams fast providers without blocking on failing or slow sources', async () => {
    const controller = new AbortController();
    const settledOrder: Array<{name: string; ok: boolean; count?: number}> = [];

    const providers = [
      {name: 'FastProvider', delay: 5, items: ['Good Doctor S1']},
      {name: 'FailingProvider', delay: 10, fail: true},
      {name: 'SecondFast', delay: 15, items: ['Good Doctor S2', 'Good Doctor S3']},
    ];

    await runProviderSearches({
      providers,
      concurrency: 2,
      timeoutMs: 2000,
      signal: controller.signal,
      search: async (p) => {
        await new Promise<void>(r => setTimeout(r, p.delay));
        if (p.fail) throw new Error('Network error');
        return p.items ?? [];
      },
      onSettled: (p, outcome) => {
        if ('error' in outcome) {
          settledOrder.push({name: p.name, ok: false});
        } else {
          settledOrder.push({name: p.name, ok: true, count: outcome.posts.length});
        }
      },
    });

    expect(settledOrder).toHaveLength(3);
    expect(settledOrder.find(x => x.name === 'FastProvider')).toEqual({
      name: 'FastProvider',
      ok: true,
      count: 1,
    });
    expect(settledOrder.find(x => x.name === 'FailingProvider')).toEqual({
      name: 'FailingProvider',
      ok: false,
    });
    expect(settledOrder.find(x => x.name === 'SecondFast')).toEqual({
      name: 'SecondFast',
      ok: true,
      count: 2,
    });
  });

  it('aborts pending work cleanly when parent AbortSignal fires', async () => {
    const controller = new AbortController();
    const settled: string[] = [];

    const runPromise = runProviderSearches({
      providers: [{name: 'Slow'}],
      concurrency: 1,
      timeoutMs: 5000,
      signal: controller.signal,
      search: () => new Promise<string[]>(resolve => setTimeout(() => resolve(['never']), 3000)),
      onSettled: p => settled.push(p.name),
    });

    controller.abort();
    await runPromise;
    expect(settled).toHaveLength(0);
  });
});
