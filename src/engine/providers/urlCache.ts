import {cacheStorage} from '../storage/mmkv';

const EXPIRE_MS = 60 * 60 * 1000;

export const getBaseUrl = async (providerValue: string): Promise<string> => {
  try {
    const cachedUrl = cacheStorage.getString(`lumeo.baseUrl.${providerValue}`);
    const cachedTime = cacheStorage.getNumber(`lumeo.baseUrlTime.${providerValue}`, 0);
    if (cachedUrl && cachedTime && Date.now() - cachedTime < EXPIRE_MS) {
      return cachedUrl;
    }
    return '';
  } catch {
    return '';
  }
};

export const setBaseUrlCache = (providerValue: string, url: string): void => {
  cacheStorage.setString(`lumeo.baseUrl.${providerValue}`, url);
  cacheStorage.setNumber(`lumeo.baseUrlTime.${providerValue}`, Date.now());
};
