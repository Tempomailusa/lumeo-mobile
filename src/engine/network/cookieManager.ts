import CookieManager from '@preeternal/react-native-cookie-manager';
import {Platform} from 'react-native';

export const getCookieHeader = async (url: string): Promise<string> => {
  try {
    const cookies = await CookieManager.get(url);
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
    const cookies = await CookieManager.get(url);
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
    }
  } catch {}
};

export const clearAllCookies = async (): Promise<void> => {
  try {
    await CookieManager.clearAll(true);
  } catch {}
};
