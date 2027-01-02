jest.mock('../../storage/mmkv', () => {
  const mem = new Map<string, string>();
  return {
    appStorage: {
      setJson: (k: string, v: unknown) => mem.set(k, JSON.stringify(v)),
      getJson: (k: string) => {
        const s = mem.get(k);
        return s ? JSON.parse(s) : undefined;
      },
      delete: (k: string) => mem.delete(k),
    },
  };
});

import {
  buildTitleShareUrl,
  buildWatchTogetherUrl,
  consumePendingDeepLink,
  parseLumeoDeepLink,
  savePendingDeepLink,
} from '../deepLinkService';

describe('deepLinkService', () => {
  it('builds and parses title deep links cleanly with clean titles', () => {
    const url = buildTitleShareUrl({
      provider: 'movies4u',
      link: 'https://example.com/black-doves',
      title: 'Black Doves (Season 1)',
      poster: 'https://img.example/poster.jpg',
    });
    const parsed = parseLumeoDeepLink(url);
    expect(parsed).toEqual({
      kind: 'title',
      provider: 'movies4u',
      link: 'https://example.com/black-doves',
      title: 'Black Doves',
      poster: 'https://img.example/poster.jpg',
    });
  });

  it('extracts lumeo://watch links from shared messages and parses compact WT codes', () => {
    const url = buildWatchTogetherUrl({
      room: '0123456789abcdef0123456789abcdef',
      code: '482910',
      provider: 'movies4u',
      link: 'https://example.com/show',
      episodeLink: 'https://example.com/ep1',
      title: 'Black Doves (Hindi Dubbed)',
    });
    const fromMsg = parseLumeoDeepLink(`Join me!\n${url}\nLet's go`);
    expect(fromMsg).toMatchObject({
      kind: 'watch',
      room: '0123456789abcdef0123456789abcdef',
      code: '482910',
      provider: 'movies4u',
      link: 'https://example.com/show',
      episodeLink: 'https://example.com/ep1',
      title: 'Black Doves',
    });

    const fromCode = parseLumeoDeepLink('WT:0123456789abcdef0123456789abcdef:482910');
    expect(fromCode).toMatchObject({
      kind: 'watch',
      room: '0123456789abcdef0123456789abcdef',
      code: '482910',
    });
  });

  it('queues and consumes pending deep links across onboarding setup', () => {
    const url = buildTitleShareUrl({
      provider: 'netflix',
      link: 'https://example.com/123',
      title: 'Dune 2',
    });
    savePendingDeepLink(url);
    const consumed = consumePendingDeepLink();
    expect(consumed).toMatchObject({
      kind: 'title',
      provider: 'netflix',
      link: 'https://example.com/123',
      title: 'Dune 2',
    });
    expect(consumePendingDeepLink()).toBeNull();
  });
});
