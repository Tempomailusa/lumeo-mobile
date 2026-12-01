import CookieManager from '@preeternal/react-native-cookie-manager';
import {Platform} from 'react-native';

const readMergedCookies = async (
  url: string,
): Promise<Record<string, {name?: string; value?: string}>> => {
  try {
    await CookieManager.flush?.().catch(() => {});
  } catch {}
  const merged: Record<string, {name?: string; value?: string}> = {};
  const stores = await Promise.all([
    CookieManager.get(url, true).catch(() => ({})),
    CookieManager.get(url, false).catch(() => ({})),
  ]);
  for (const store of stores) {
    if (!store || typeof store !== 'object') continue;
    for (const [k, v] of Object.entries(store)) {
      if (v && (v as any).value != null) {
        merged[k] = v as any;
      }
    }
  }
  return merged;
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
