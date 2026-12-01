const mockMemory = new Map<string, string | number | boolean>();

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

import {
  buildRequestCookieHeader,
  getJarCookieHeader,
  storeSetCookies,
  updateRedirectCookieHeader,
} from '../providerCookieJar';

describe('providerCookieJar', () => {
  beforeEach(() => {
    mockMemory.clear();
  });

  it('isolates Set-Cookie headers per provider author and sends them to matching hosts', () => {
    storeSetCookies('authorA', 'https://cdn.example.com/e/1', [
      'cf_clearance=abc123; Domain=.example.com; Path=/; HttpOnly',
      'sess=xyz',
    ]);
    storeSetCookies('authorB', 'https://cdn.example.com/e/1', ['cf_clearance=other']);

    const headerA = getJarCookieHeader('authorA', 'https://stream.example.com/video.m3u8');
    const headerB = getJarCookieHeader('authorB', 'https://stream.example.com/video.m3u8');

    expect(headerA).toContain('cf_clearance=abc123');
    expect(headerA).not.toContain('sess=xyz'); // host-only for cdn.example.com
    expect(headerB).not.toContain('cf_clearance=abc123');
  });

  it('tracks per-hop redirect cookies cleanly and keeps provider supplied cookies prioritized', () => {
    storeSetCookies('authorA', 'https://edge.site/play', ['token=fromJar; Path=/']);
    const initial = buildRequestCookieHeader(
      'authorA',
      'https://edge.site/play',
      'token=providerWin; custom=1',
    );
    expect(initial).toContain('token=providerWin');
    expect(initial).toContain('custom=1');

    const hopped = updateRedirectCookieHeader(
      'https://edge.site/play',
      initial,
      ['token=freshFromHop; Path=/', 'extra=2'],
    );
    expect(hopped).toContain('token=freshFromHop');
    expect(hopped).toContain('extra=2');
    expect(hopped).toContain('custom=1');
  });
});
