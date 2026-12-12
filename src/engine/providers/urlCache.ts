import {cacheStorage} from '../storage/mmkv';

const EXPIRE_MS = 60 * 60 * 1000;
const SOFT_REFRESH_MS = 15 * 60 * 1000;
const URLS_MAP_KEY = 'lumeo.urlsJsonMap.v1';
const URLS_TIME_KEY = 'lumeo.urlsJsonTime.v1';

const URLS_ENDPOINTS = [
  'https://raw.githubusercontent.com/Tempomailusa/lumeo-providers/refs/heads/main/urls.json',
  'https://cdn.jsdelivr.net/gh/Tempomailusa/lumeo-providers@main/urls.json',
  'https://raw.githubusercontent.com/Zenda-Cross/vega-providers/refs/heads/main/urls.json',
  'https://cdn.jsdelivr.net/gh/Zenda-Cross/vega-providers@main/urls.json',
];

type UrlsMap = Record<string, {name?: string; url?: string}>;

let memMap: UrlsMap | null = null;
let memRaw: string | null = null;
let memTime = 0;
let inFlightSync: Promise<UrlsMap> | null = null;

function loadStoredMap(): {map: UrlsMap; raw: string; ts: number} | null {
  if (memMap && memRaw && memTime > 0) {
    return {map: memMap, raw: memRaw, ts: memTime};
  }
  const raw = cacheStorage.getString(URLS_MAP_KEY);
  const ts = cacheStorage.getNumber(URLS_TIME_KEY, 0);
  if (!raw || !ts) return null;
  try {
    const parsed = JSON.parse(raw) as UrlsMap;
    if (parsed && typeof parsed === 'object') {
      memMap = parsed;
      memRaw = raw;
      memTime = ts;
      return {map: parsed, raw, ts};
    }
  } catch {}
  return null;
}

export function saveUrlsMapJson(rawText: string): boolean {
  try {
    const parsed = JSON.parse(rawText) as UrlsMap;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const normalized = JSON.stringify(parsed);
    memMap = parsed;
    memRaw = normalized;
    memTime = Date.now();
    cacheStorage.setString(URLS_MAP_KEY, normalized);
    cacheStorage.setNumber(URLS_TIME_KEY, memTime);
    return true;
  } catch {
    return false;
  }
}

export function getCachedUrlsJsonText(allowStale = true): {raw: string; fresh: boolean} | null {
  const stored = loadStoredMap();
  if (!stored) return null;
  const age = Date.now() - stored.ts;
  if (age < SOFT_REFRESH_MS) return {raw: stored.raw, fresh: true};
  if (allowStale && age < EXPIRE_MS * 6) return {raw: stored.raw, fresh: false};
  return null;
}

export async function syncUrlsConfig(force = false): Promise<UrlsMap> {
  if (!force) {
    const stored = loadStoredMap();
    if (stored && Date.now() - stored.ts < SOFT_REFRESH_MS) {
      return stored.map;
    }
  }
  if (inFlightSync) return inFlightSync;

  inFlightSync = (async (): Promise<UrlsMap> => {
    for (const endpoint of URLS_ENDPOINTS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      try {
        const res = await fetch(endpoint, {signal: controller.signal});
        if (!res.ok) continue;
        const text = await res.text();
        if (saveUrlsMapJson(text)) {
          return memMap || {};
        }
      } catch {
      } finally {
        clearTimeout(timer);
      }
    }
    return loadStoredMap()?.map || {};
  })().finally(() => {
    inFlightSync = null;
  });

  return inFlightSync;
}

export const getBaseUrl = async (providerValue: string): Promise<string> => {
  try {
    const cachedUrl = cacheStorage.getString(`lumeo.baseUrl.${providerValue}`);
    const cachedTime = cacheStorage.getNumber(`lumeo.baseUrlTime.${providerValue}`, 0);
    if (cachedUrl && cachedTime && Date.now() - cachedTime < EXPIRE_MS) {
      return cachedUrl;
    }
    const stored = loadStoredMap();
    const hit = stored?.map?.[providerValue]?.url;
    if (hit) {
      if (Date.now() - (stored?.ts || 0) >= SOFT_REFRESH_MS) {
        void syncUrlsConfig(false);
      }
      return hit;
    }
    const map = await syncUrlsConfig(false);
    const resolved = map?.[providerValue]?.url || '';
    if (resolved) setBaseUrlCache(providerValue, resolved);
    return resolved;
  } catch {
    return '';
  }
};

export const setBaseUrlCache = (providerValue: string, url: string): void => {
  cacheStorage.setString(`lumeo.baseUrl.${providerValue}`, url);
  cacheStorage.setNumber(`lumeo.baseUrlTime.${providerValue}`, Date.now());
};
