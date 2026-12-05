import CookieManager from '@preeternal/react-native-cookie-manager';
import {Platform} from 'react-native';

export interface NativeCookie {
  name: string;
  value: string;
  domain?: string;
  path?: string;
  secure?: boolean;
  httpOnly?: boolean;
  expires?: string;
}

const readMergedCookies = async (
  url: string,
): Promise<Record<string, NativeCookie>> => {
  try {
    await CookieManager.flush?.().catch(() => {});
  } catch {}
  const merged: Record<string, NativeCookie> = {};
  const stores = await Promise.all([
    CookieManager.get(url, true).catch(() => ({})),
    CookieManager.get(url, false).catch(() => ({})),
  ]);
  for (const store of stores) {
    if (!store || typeof store !== 'object') continue;
    for (const [k, v] of Object.entries(store)) {
      const cookie = v as NativeCookie | undefined;
      if (cookie && cookie.value != null) {
        merged[k] = {
          name: cookie.name || k,
          value: String(cookie.value),
          domain: cookie.domain,
          path: cookie.path,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          expires: cookie.expires,
        };
      }
    }
  }
  return merged;
};

export const getCookieObjects = async (url: string): Promise<NativeCookie[]> => {
  try {
    return Object.values(await readMergedCookies(url));
  } catch {
    return [];
  }
};

export const getCookieHeader = async (url: string): Promise<string> => {
  try {
    const cookies = await readMergedCookies(url);
    return Object.entries(cookies)
      .map(([name, c]) => `${name}=${c.value}`)
      .join('; ');
  } catch {
    return '';
  }
};

export const getCookieMap = async (
  url: string,
): Promise<Record<string, string>> => {
  try {
    const cookies = await readMergedCookies(url);
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(cookies)) {
      if (v?.value != null) out[k] = String(v.value);
    }
    return out;
  } catch {
    return {};
  }
};

export const deleteCookie = async (
  url: string,
  name: string,
  domain?: string,
): Promise<void> => {
  try {
    const cm = CookieManager as any;
    if (typeof cm.clearByName === 'function') {
      const cleared = await cm.clearByName(url, name).catch(() => false);
      if (cleared) {
        await CookieManager.flush?.().catch(() => {});
        return;
      }
    }
    const domains: Array<string | undefined> = [undefined];
    try {
      const host = new URL(url).hostname;
      domains.push(host, `.${host}`);
    } catch {}
    if (domain) domains.push(domain);
    for (const d of domains) {
      await CookieManager.set(url, {
        name,
        value: '',
        domain: d,
        expires: '1970-01-01T00:00:00.00Z',
        path: '/',
      }).catch(() => {});
    }
    await CookieManager.flush?.().catch(() => {});
  } catch {}
};

export const clearSiteCookies = async (url: string): Promise<void> => {
  const objects = await getCookieObjects(url);
  for (const cookie of objects) {
    await deleteCookie(url, cookie.name, cookie.domain);
  }
};

export const setCookieString = async (
  url: string,
  cookieHeader: string,
): Promise<void> => {
  try {
    if (Platform.OS === 'android' || Platform.OS === 'ios') {
      await CookieManager.setFromResponse(url, cookieHeader);
      await CookieManager.flush?.().catch(() => {});
    }
  } catch {}
};

export const clearAllCookies = async (): Promise<void> => {
  try {
    await CookieManager.clearAll(true);
  } catch {}
};
