import {getDomain} from 'tldts';

const isPrivateIpv4 = (parts: number[]): boolean => {
  const [first, second] = parts;
  if (first === 10 || first === 127 || first === 0) return true;
  if (first === 169 && second === 254) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  if (first === 192 && second === 168) return true;
  if (first === 100 && second >= 64 && second <= 127) return true;
  return first >= 224;
};

export const isPrivateHostname = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !normalized ||
    normalized === 'localhost' ||
    normalized === '::1' ||
    normalized === '::' ||
    normalized === '0.0.0.0' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal')
  ) {
    return true;
  }

  const ipv4 = normalized.split('.');
  if (ipv4.length === 4) {
    const parts = ipv4.map(Number);
    if (parts.every(p => Number.isInteger(p) && p >= 0 && p <= 255)) {
      return isPrivateIpv4(parts);
    }
  }

  if (normalized.includes(':')) {
    return (
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb')
    );
  }
  return false;
};

export const validateProviderUrl = (value: unknown): URL => {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Provider URL is required');
  }
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('Provider URL is invalid');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Provider URL protocol not allowed');
  }
  if (url.username || url.password || isPrivateHostname(url.hostname)) {
    throw new Error('Provider URL host not allowed');
  }
  return url;
};

export const isSafeExternalUrl = (value: unknown): boolean => {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    const {protocol} = new URL(value.trim());
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

export const isSameSite = (a: string, b: string): boolean => {
  const left = a.toLowerCase().replace(/^www\./, '');
  const right = b.toLowerCase().replace(/^www\./, '');
  if (left === right) return true;
  const ld = getDomain(left, {allowPrivateDomains: true});
  const rd = getDomain(right, {allowPrivateDomains: true});
  return Boolean(ld && rd && ld === rd);
};
