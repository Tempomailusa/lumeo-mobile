import {NativeModules, Platform} from 'react-native';
import axios, {type AxiosRequestConfig} from 'axios';
import {commonHeaders} from '../providers/headers';
import {getCookieHeader, setCookieString} from '../network/cookieManager';
import {bytesToBase64, base64ToBytes} from './base64';
import {
  MAX_RESPONSE_BYTES,
  type SerializedRequest,
  type SerializedResponse,
} from './protocol';
import {providerRateLimiter} from './rateLimiter';
import {isPrivateHostname, validateProviderUrl} from './urlGuard';

const REQUEST_TIMEOUT_MS = 30_000;
const BLOCKED_REQUEST_HEADERS = new Set(['set-cookie', 'set-cookie2']);

const toAxiosBody = (body: SerializedRequest['body']): unknown => {
  if (body.kind === 'none') return undefined;
  if (body.kind === 'text') return body.value;
  return base64ToBytes(body.value);
};

const normalizeHeaders = (entries: Array<[string, string]>): Record<string, string> => {
  const merged: Record<string, string> = {...commonHeaders};
  for (const [rawKey, value] of entries) {
    const key = String(rawKey).trim();
    if (!key || BLOCKED_REQUEST_HEADERS.has(key.toLowerCase())) continue;
    if (/[\r\n]/.test(key) || /[\r\n]/.test(String(value))) {
      throw new Error('Invalid header value');
    }
    merged[key] = String(value);
  }
  return merged;
};

const toBytes = (data: unknown): Uint8Array => {
  if (data == null) return new Uint8Array(0);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (typeof data === 'string') {
    const bytes = new Uint8Array(data.length);
    for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i) & 0xff;
    return bytes;
  }
  const text = JSON.stringify(data) ?? '';
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff;
  return bytes;
};

const flattenResponseHeaders = (raw: unknown): Array<[string, string]> => {
  const entries: Array<[string, string]> = [];
  if (!raw || typeof raw !== 'object') return entries;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(value)) entries.push([key, value.join(', ')]);
    else if (value != null) entries.push([key, String(value)]);
  }
  return entries;
};

export const providerFetch = async (
  rawUrl: unknown,
  request: SerializedRequest,
): Promise<SerializedResponse> => {
  const url = validateProviderUrl(rawUrl);
  const release = await providerRateLimiter.acquire(url.hostname);

  try {
    const headers = normalizeHeaders(request.headers ?? []);
    const body = request.body ?? {kind: 'none'};
    if (
      body.kind === 'base64' &&
      body.contentType &&
      !Object.keys(headers).some(k => k.toLowerCase() === 'content-type')
    ) {
      headers['Content-Type'] = body.contentType;
    }

    const cookieKey = Object.keys(headers).find(k => k.toLowerCase() === 'cookie');
    if (cookieKey && headers[cookieKey]) {
      await setCookieString(url.toString(), headers[cookieKey]);
    }
    const nativeCookies = await getCookieHeader(url.toString());
    if (nativeCookies) {
      headers.Cookie = headers.Cookie ? `${headers.Cookie}; ${nativeCookies}` : nativeCookies;
    }

    if (Platform.OS === 'android' && NativeModules.ProviderHttpModule?.fetch) {
      const options: Record<string, unknown> = {
        method: (request.method || 'GET').toUpperCase(),
        headers: Object.entries(headers),
        redirect: request.redirect || 'follow',
        timeoutMs: REQUEST_TIMEOUT_MS,
      };
      if (body.kind === 'base64') {
        options.bodyBase64 = body.value;
        if (body.contentType) options.contentType = body.contentType;
      } else if (body.kind === 'text') {
        options.bodyText = body.value;
      }

      const res = await NativeModules.ProviderHttpModule.fetch(url.toString(), options);
      const finalUrl: string = res.url || url.toString();
      try {
        const resolved = new URL(finalUrl);
        if (isPrivateHostname(resolved.hostname)) {
          throw new Error('Provider request redirected to a blocked host');
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes('blocked host')) throw err;
      }

      const outHeaders: Array<[string, string]> = [];
      for (const pair of res.headers || []) {
        if (pair && pair.length >= 2) {
          outHeaders.push(pair);
          if (pair[0].toLowerCase() === 'set-cookie') {
            outHeaders.push(['x-set-cookie', pair[1]]);
            await setCookieString(url.toString(), pair[1]);
          }
        }
      }
      return {
        status: res.status,
        statusText: res.statusText || '',
        url: finalUrl,
        headers: outHeaders,
        bodyBase64: res.bodyBase64 || '',
      };
    }

    const abortController = new AbortController();
    const isManualRedirect = request.redirect === 'manual';
    const config: AxiosRequestConfig = {
      url: url.toString(),
      method: (request.method || 'GET').toUpperCase() as AxiosRequestConfig['method'],
      headers,
      data: toAxiosBody(body),
      responseType: 'arraybuffer',
      timeout: REQUEST_TIMEOUT_MS,
      maxRedirects: isManualRedirect ? 0 : 5,
      signal: abortController.signal,
      validateStatus: () => true,
      transformResponse: [],
    };
    const response = await axios.request(config);
    const finalUrl = (response.request?.responseURL as string | undefined) || url.toString();
    try {
      const resolved = new URL(finalUrl);
      if (isPrivateHostname(resolved.hostname)) {
        throw new Error('Provider request redirected to a blocked host');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('blocked host')) throw err;
    }

    const bytes = toBytes(response.data);
    if (bytes.byteLength > MAX_RESPONSE_BYTES) {
      throw new Error('Provider response exceeds size limit');
    }
    return {
      status: response.status,
      statusText: response.statusText ?? '',
      url: finalUrl,
      headers: flattenResponseHeaders(response.headers),
      bodyBase64: bytesToBase64(bytes),
    };
  } finally {
    release();
  }
};
