import * as Crypto from 'expo-crypto';
import {getBaseUrl} from '../providers/urlCache';
import {openWebView} from './wafResolver';
import type {OpenWebViewOptions} from '../providers/types';
import {bytesToBase64} from './base64';
import {getJarCookieMap, storeJarCookies} from './providerCookieJar';
import {providerFetch} from './providerFetch';
import type {RpcOperation, SerializedRequest} from './protocol';
import {validateProviderUrl} from './urlGuard';
import {providerKvStorage} from '../storage/mmkv';

const KV_KEYS_INDEX = 'lumeo.providerKvIndex';

const scopedKey = (providerValue: string, key: string) =>
  `${providerValue}:${key}`;

const getIndex = (providerValue: string): string[] =>
  providerKvStorage.getJson<string[]>(`${KV_KEYS_INDEX}:${providerValue}`) || [];

const saveIndex = (providerValue: string, keys: string[]): void => {
  providerKvStorage.setJson(`${KV_KEYS_INDEX}:${providerValue}`, keys);
};

const digestAlgorithms: Record<string, Crypto.CryptoDigestAlgorithm> = {
  MD5: Crypto.CryptoDigestAlgorithm.MD5,
  'SHA-1': Crypto.CryptoDigestAlgorithm.SHA1,
  'SHA-256': Crypto.CryptoDigestAlgorithm.SHA256,
  'SHA-384': Crypto.CryptoDigestAlgorithm.SHA384,
  'SHA-512': Crypto.CryptoDigestAlgorithm.SHA512,
};

export const handleProviderRpc = async (
  providerValue: string,
  operation: RpcOperation,
  args: any,
  author?: string,
  signal?: AbortSignal,
): Promise<unknown> => {
  switch (operation) {
    case 'fetch':
      return providerFetch(
        author || 'default',
        args?.url,
        (args?.init ?? {headers: [], body: {kind: 'none'}}) as SerializedRequest,
        signal,
      );

    case 'getBaseUrl':
      return getBaseUrl(String(args?.providerValue ?? providerValue));

    case 'getCookies': {
      const url = validateProviderUrl(args?.url);
      return getJarCookieMap(author, url.toString());
    }

    case 'openWebView': {
      const url = validateProviderUrl(args?.url);
      const result = await openWebView(
        url.toString(),
        (args?.options ?? undefined) as OpenWebViewOptions | undefined,
        author,
      );
      if (result.cookieMap && Object.keys(result.cookieMap).length > 0) {
        storeJarCookies(
          author,
          result.url || url.toString(),
          Object.entries(result.cookieMap).map(([name, value]) => ({
            name,
            value,
          })),
        );
      }
      return {...result, cookie: result.cookies};
    }

    case 'crypto': {
      const method = String(args?.method ?? '');
      if (method === 'digestStringAsync') {
        const algo = digestAlgorithms[String(args?.algorithm ?? 'SHA-256')];
        if (!algo) throw new Error(`Unsupported digest algorithm: ${args?.algorithm}`);
        return Crypto.digestStringAsync(algo, String(args?.data ?? ''), args?.options);
      }
      if (method === 'getRandomBytesAsync') {
        const count = Number(args?.byteCount ?? 0);
        if (!Number.isInteger(count) || count <= 0 || count > 1024) {
          throw new Error('Invalid byteCount');
        }
        const bytes = await Crypto.getRandomBytesAsync(count);
        return bytesToBase64(bytes);
      }
      throw new Error(`Unsupported crypto method: ${method}`);
    }

    case 'kvGet': {
      const key = String(args?.key ?? '').trim();
      if (!key) throw new Error('Invalid KV key');
      const raw = providerKvStorage.getString(scopedKey(providerValue, key));
      if (raw === undefined) return undefined;
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    }

    case 'kvSet': {
      const key = String(args?.key ?? '').trim();
      if (!key) throw new Error('Invalid KV key');
      const value = args?.value;
      const idx = getIndex(providerValue);
      if (value === undefined) {
        providerKvStorage.delete(scopedKey(providerValue, key));
        saveIndex(providerValue, idx.filter(k => k !== key));
        return;
      }
      providerKvStorage.setString(scopedKey(providerValue, key), JSON.stringify(value));
      if (!idx.includes(key)) saveIndex(providerValue, [...idx, key]);
      return;
    }

    case 'kvDelete': {
      const key = String(args?.key ?? '').trim();
      if (!key) throw new Error('Invalid KV key');
      const idx = getIndex(providerValue);
      const existed = idx.includes(key);
      providerKvStorage.delete(scopedKey(providerValue, key));
      saveIndex(providerValue, idx.filter(k => k !== key));
      return existed;
    }

    case 'kvKeys':
      return getIndex(providerValue);

    case 'kvClear': {
      const idx = getIndex(providerValue);
      for (const k of idx) providerKvStorage.delete(scopedKey(providerValue, k));
      saveIndex(providerValue, []);
      return;
    }

    default:
      throw new Error(`Unsupported provider operation: ${operation}`);
  }
};
