import {MMKVLoader} from 'react-native-mmkv-storage';

class MmkvAdapter {
  private mmkv: any;
  constructor(id: string) {
    this.mmkv = new MMKVLoader().withInstanceID(id).initialize();
  }
  getString(key: string): string | undefined {
    return this.mmkv.getString(key) ?? undefined;
  }
  setString(key: string, value: string): void {
    this.mmkv.setString(key, value);
  }
  getBool(key: string, fallback = false): boolean {
    const val = this.mmkv.getBool(key);
    return typeof val === 'boolean' ? val : fallback;
  }
  setBool(key: string, value: boolean): void {
    this.mmkv.setBool(key, value);
  }
  getNumber(key: string, fallback = 0): number {
    const val = this.mmkv.getInt(key);
    return typeof val === 'number' && !Number.isNaN(val) ? val : fallback;
  }
  setNumber(key: string, value: number): void {
    this.mmkv.setInt(key, value);
  }
  getJson<T>(key: string): T | undefined {
    const raw = this.getString(key);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return undefined;
    }
  }
  setJson(key: string, value: unknown): void {
    this.setString(key, JSON.stringify(value));
  }
  delete(key: string): void {
    this.mmkv.removeItem(key);
  }
  clearAll(): void {
    this.mmkv.clearStore();
  }
}

export const appStorage = new MmkvAdapter('lumeo.main');
export const cacheStorage = new MmkvAdapter('lumeo.cache');
export const providerKvStorage = new MmkvAdapter('lumeo.providerKv');
export const providerCookieStorage = new MmkvAdapter('lumeo.providerCookies');
export const progressStorage = new MmkvAdapter('lumeo.progress');
