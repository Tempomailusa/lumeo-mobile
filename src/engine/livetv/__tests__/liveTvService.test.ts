jest.mock('react-native-mmkv-storage', () => {
  const stores = new Map<string, Map<string, unknown>>();
  return {
    MMKVLoader: jest.fn().mockImplementation(() => ({
      withInstanceID: (id: string) => ({
        initialize: () => {
          if (!stores.has(id)) stores.set(id, new Map());
          const mem = stores.get(id)!;
          return {
            getString: (k: string) => {
              const v = mem.get(k);
              return typeof v === 'string' ? v : null;
            },
            setString: (k: string, v: string) => mem.set(k, v),
            getBool: (k: string) => {
              const v = mem.get(k);
              return typeof v === 'boolean' ? v : null;
            },
            setBool: (k: string, v: boolean) => mem.set(k, v),
            getInt: (k: string) => {
              const v = mem.get(k);
              return typeof v === 'number' ? v : null;
            },
            setInt: (k: string, v: number) => mem.set(k, v),
            removeItem: (k: string) => mem.delete(k),
            clearStore: () => mem.clear(),
          };
        },
      }),
    })),
  };
});

import {clearLiveTvCache, parseM3uPlaylist} from '../liveTvService';

describe('liveTvService (iptv-org M3U & cache)', () => {
  it('parses EXTINF logos, groups, qualities, NSFW flags, and EXTVLCOPT headers cleanly', () => {
    const sample = `#EXTM3U
#EXTINF:-1 tvg-id="News24.in" tvg-logo="https://img.test/news.png" group-title="News",India News (1080p) [Geo-blocked]
#EXTVLCOPT:http-user-agent=LumeoAgent/1.0
#EXTVLCOPT:http-referrer=https://news.example.com
https://cdn.example.com/live/news.m3u8
#EXTINF:-1 tvg-id="Adult.xx" group-title="XXX",Adult Feed
https://cdn.example.com/adult/index.m3u8
`;
    const list = parseM3uPlaylist(sample, {country: 'IN'});
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      id: 'News24.in',
      name: 'India News [Geo-blocked]',
      category: 'News',
      quality: '1080p',
      url: 'https://cdn.example.com/live/news.m3u8',
      headers: {
        'User-Agent': 'LumeoAgent/1.0',
        Referer: 'https://news.example.com',
      },
      isNsfw: false,
    });
    expect(list[1].isNsfw).toBe(true);
    expect(() => clearLiveTvCache()).not.toThrow();
  });
});
