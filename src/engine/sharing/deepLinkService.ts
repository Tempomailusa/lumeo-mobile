import {Share} from 'react-native';
import {cleanMediaTitle} from '../providers/sourceMatcher';
import {appStorage} from '../storage/mmkv';

const PENDING_DEEP_LINK_KEY = 'lumeo.pendingDeepLink.v1';

export type ParsedLumeoDeepLink =
  | {
      kind: 'title';
      provider: string;
      link: string;
      title?: string;
      poster?: string;
    }
  | {
      kind: 'watch';
      room: string;
      code: string;
      provider: string;
      link: string;
      episodeLink?: string;
      title?: string;
      episodeTitle?: string;
      poster?: string;
      type?: string;
    }
  | {
      kind: 'add_source';
      url: string;
    };

function parseQueryParams(rawQuery: string): Record<string, string> {
  const out: Record<string, string> = {};
  const clean = rawQuery.replace(/^\?/, '');
  if (!clean) return out;
  for (const part of clean.split('&')) {
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    const k = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
    const v = eqIdx >= 0 ? part.slice(eqIdx + 1) : '';
    try {
      out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function encodeQueryParams(params: Record<string, string | undefined>): string {
  return Object.entries(params)
    .filter(([, v]) => Boolean(v))
    .map(
      ([k, v]) =>
        `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`,
    )
    .join('&');
}

export function buildTitleShareUrl(params: {
  provider: string;
  link: string;
  title?: string;
  poster?: string;
}): string {
  const cleanTitle = cleanMediaTitle(params.title) || params.title;
  const qs = encodeQueryParams({
    provider: params.provider,
    link: params.link,
    title: cleanTitle,
    poster: params.poster,
  });
  return `lumeo://title?${qs}`;
}

export function buildWatchTogetherUrl(params: {
  room: string;
  code: string;
  provider: string;
  link: string;
  episodeLink?: string;
  title?: string;
  episodeTitle?: string;
  poster?: string;
  type?: string;
}): string {
  const cleanTitle = cleanMediaTitle(params.title) || params.title;
  const qs = encodeQueryParams({
    room: params.room,
    code: params.code,
    provider: params.provider,
    link: params.link,
    ep: params.episodeLink,
    title: cleanTitle,
    epTitle: params.episodeTitle,
    poster: params.poster,
    type: params.type,
  });
  return `lumeo://watch?${qs}`;
}

export async function shareTitleDeepLink(params: {
  provider: string;
  link: string;
  title: string;
  poster?: string;
}): Promise<void> {
  const cleanTitle = cleanMediaTitle(params.title) || params.title;
  const deepUrl = buildTitleShareUrl(params);
  await Share.share({
    title: cleanTitle,
    message:
      `Watch "${cleanTitle}" on Lumeo!\n\n` +
      `Open in Lumeo:\n${deepUrl}\n\n` +
      `New to Lumeo? Install & complete quick setup first:\nhttps://play.google.com/store/apps/details?id=com.omedvasi.lumeo`,
  });
}

export function parseLumeoDeepLink(rawUrl?: string | null): ParsedLumeoDeepLink | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();

  // Support compact pasted Watch Party token: "WT:<32hex>:<code>" or "<32hex>:<code>"
  const compactWatch = trimmed.match(/^(?:WT:)?([a-f0-9]{32}):(\d{6})$/i);
  if (compactWatch) {
    return {
      kind: 'watch',
      room: compactWatch[1].toLowerCase(),
      code: compactWatch[2],
      provider: '',
      link: '',
    };
  }

  // Extract lumeo://... even if user pasted the whole share message text
  const urlMatch = trimmed.match(/lumeo:\/\/[^\s]+/i);
  const url = urlMatch ? urlMatch[0] : trimmed;
  if (!/^lumeo:\/\//i.test(url)) return null;

  const withoutScheme = url.replace(/^lumeo:\/\//i, '');
  const qIdx = withoutScheme.indexOf('?');
  const hostPath = (qIdx >= 0 ? withoutScheme.slice(0, qIdx) : withoutScheme)
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase();
  const qp = qIdx >= 0 ? parseQueryParams(withoutScheme.slice(qIdx + 1)) : {};

  if (hostPath === 'title' && qp.link) {
    return {
      kind: 'title',
      provider: qp.provider || '',
      link: qp.link,
      title: qp.title,
      poster: qp.poster,
    };
  }

  if (hostPath === 'watch' && qp.room && qp.code) {
    return {
      kind: 'watch',
      room: qp.room.toLowerCase(),
      code: qp.code,
      provider: qp.provider || '',
      link: qp.link || '',
      episodeLink: qp.ep,
      title: qp.title,
      episodeTitle: qp.epTitle,
      poster: qp.poster,
      type: qp.type,
    };
  }

  if (hostPath === 'add-source' && qp.url) {
    return {
      kind: 'add_source',
      url: qp.url,
    };
  }

  return null;
}

export function savePendingDeepLink(rawUrl: string): void {
  const parsed = parseLumeoDeepLink(rawUrl);
  if (!parsed) return;
  appStorage.setJson(PENDING_DEEP_LINK_KEY, parsed);
}

export function consumePendingDeepLink(): ParsedLumeoDeepLink | null {
  const saved = appStorage.getJson<ParsedLumeoDeepLink>(PENDING_DEEP_LINK_KEY);
  if (saved) {
    appStorage.delete(PENDING_DEEP_LINK_KEY);
  }
  return saved || null;
}
