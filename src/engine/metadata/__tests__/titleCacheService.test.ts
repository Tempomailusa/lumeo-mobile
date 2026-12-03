const mockMem = new Map<string, string>();

jest.mock('react-native', () => ({
  Image: {
    prefetch: jest.fn().mockResolvedValue(true),
  },
}));

jest.mock('../../storage/mmkv', () => ({
  cacheStorage: {
    getJson: <T>(key: string): T | undefined => {
      const raw = mockMem.get(key);
      return raw ? (JSON.parse(raw) as T) : undefined;
    },
    setJson: (key: string, val: unknown) => {
      mockMem.set(key, JSON.stringify(val));
    },
  },
}));

jest.mock('../../providers/providerManager', () => ({
  providerManager: {
    getMetaData: jest.fn(),
    getEpisodeLinks: jest.fn(),
    prefetchStreams: jest.fn(),
  },
}));

import {providerManager} from '../../providers/providerManager';
import {
  getWarmGroupEpisodes,
  getWarmTitleMeta,
  prefetchGroupEpisodes,
  prefetchTitleMeta,
  resolveDirectGroupEpisodes,
  saveCachedGroupEpisodes,
  saveCachedTitleMeta,
} from '../titleCacheService';

describe('titleCacheService', () => {
  beforeEach(() => {
    mockMem.clear();
    jest.clearAllMocks();
  });

  it('resolves directLinks and legacy group links without hiding single-option items', () => {
    expect(
      resolveDirectGroupEpisodes({
        title: '1080p',
        directLinks: [{title: '1080p Server', link: 'https://cdn.example/1080.mp4'}],
      }),
    ).toEqual([
      {
        title: '1080p Server',
        link: 'https://cdn.example/1080.mp4',
        description: undefined,
        image: undefined,
        skip: undefined,
      },
    ]);

    expect(
      resolveDirectGroupEpisodes({
        title: '720p',
        quality: '720p',
        link: 'https://cdn.example/720.mp4',
      } as any),
    ).toEqual([
      {
        title: '720p',
        link: 'https://cdn.example/720.mp4',
      },
    ]);
  });

  it('saves and warms title meta and group episodes across memory and storage', () => {
    saveCachedTitleMeta('provA', '/movie/1', {
      title: 'Example Movie',
      image: 'https://img.example/poster.jpg',
      synopsis: 'Test',
      type: 'movie',
      linkList: [{title: '1080p', episodesLink: '/eps/1'}],
    });

    const warmMeta = getWarmTitleMeta('provA', '/movie/1');
    expect(warmMeta?.data.title).toBe('Example Movie');

    saveCachedGroupEpisodes('provA', '/eps/1', [
      {title: '1080p Play', link: 'https://stream.example/1080'},
    ]);
    const warmEps = getWarmGroupEpisodes('provA', '/eps/1');
    expect(warmEps?.data).toHaveLength(1);
    expect(warmEps?.data[0].title).toBe('1080p Play');
  });

  it('deduplicates concurrent prefetchTitleMeta calls and warms Season 1 + first stream', async () => {
    (providerManager.getMetaData as jest.Mock).mockResolvedValue({
      title: 'Series X',
      image: 'https://img.example/s.jpg',
      synopsis: 'Overview',
      type: 'series',
      linkList: [{title: 'Season 1', episodesLink: '/season-1'}],
    });
    (providerManager.getEpisodeLinks as jest.Mock).mockResolvedValue([
      {title: 'Episode 1', link: '/ep-1'},
    ]);

    const [a, b] = await Promise.all([
      prefetchTitleMeta('provB', '/show/x', {warmupEpisodes: true, warmupStreams: true}),
      prefetchTitleMeta('provB', '/show/x', {warmupEpisodes: true, warmupStreams: true}),
    ]);

    expect(a?.title).toBe('Series X');
    expect(b?.title).toBe('Series X');
    expect(providerManager.getMetaData).toHaveBeenCalledTimes(1);

    await new Promise(resolve => setTimeout(resolve, 20));
    expect(providerManager.getEpisodeLinks).toHaveBeenCalledWith({
      providerValue: 'provB',
      url: '/season-1',
      priority: 'normal',
    });
    expect(providerManager.prefetchStreams).toHaveBeenCalledWith({
      providerValue: 'provB',
      link: '/ep-1',
      type: 'series',
    });
  });

  it('deduplicates concurrent prefetchGroupEpisodes calls', async () => {
    (providerManager.getEpisodeLinks as jest.Mock).mockResolvedValue([
      {title: 'Ep 1', link: '/s2-e1'},
      {title: 'Ep 2', link: '/s2-e2'},
    ]);

    const [r1, r2] = await Promise.all([
      prefetchGroupEpisodes('provC', '/season-2'),
      prefetchGroupEpisodes('provC', '/season-2'),
    ]);

    expect(r1).toHaveLength(2);
    expect(r2).toHaveLength(2);
    expect(providerManager.getEpisodeLinks).toHaveBeenCalledTimes(1);
  });
});
