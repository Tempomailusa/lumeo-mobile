import type {ProviderSource} from './types';

const DEFAULT_BRANCH = 'main';
const DEFAULT_REPOS = ['lumeo-providers', 'vega-providers'];

type SourceHost = 'github' | 'codeberg' | 'bitbucket' | 'gitlab';

const HOST_SUFFIXES: Record<string, SourceHost> = {
  gh: 'github',
  cb: 'codeberg',
  bb: 'bitbucket',
  gl: 'gitlab',
};

const buildRawUrl = (host: SourceHost, author: string, repo: string, branch = DEFAULT_BRANCH): string => {
  switch (host) {
    case 'codeberg':
      return `https://codeberg.org/${author}/${repo}/raw/branch/${branch}`;
    case 'bitbucket':
      return `https://bitbucket.org/${author}/${repo}/raw/${branch}`;
    case 'gitlab':
      return `https://gitlab.com/${author}/${repo}/-/raw/${branch}`;
    default:
      return `https://raw.githubusercontent.com/${author}/${repo}/refs/heads/${branch}`;
  }
};

export const isValidProviderPath = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.includes('..') || trimmed.includes('\\')) {
    return false;
  }
  return /^[a-zA-Z0-9._/-]+$/.test(trimmed);
};

export const getProviderFilesUrl = (
  sourceUrl: string,
  providerValue: string,
  customPath?: string,
): string => {
  const cleanBase = sourceUrl.replace(/\/+$/, '');
  if (customPath && isValidProviderPath(customPath)) {
    return `${cleanBase}/${customPath.replace(/^\/+|\/+$/g, '')}`;
  }
  return `${cleanBase}/dist/${encodeURIComponent(providerValue)}`;
};

export const createProviderSource = (rawInput: string): ProviderSource => {
  const trimmed = rawInput.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('Enter a GitHub username, repo URL, or manifest.json link');

  // Direct HTTP/HTTPS URL
  if (/^https?:\/\//i.test(trimmed)) {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const parts = url.pathname.split('/').filter(Boolean);
    const isManifest = parts[parts.length - 1] === 'manifest.json';

    if (host === 'raw.githubusercontent.com' && parts.length >= 3) {
      const [author, repo, ...rest] = parts;
      const baseSegments = isManifest ? parts.slice(0, -1) : parts;
      const baseUrl = `https://raw.githubusercontent.com/${baseSegments.join('/')}`;
      return {
        author: `${author}/${repo}`,
        url: baseUrl,
        ...(isManifest ? {manifestUrl: trimmed} : {}),
      };
    }

    if (host === 'github.com' && parts.length >= 2) {
      const [author, repo] = parts;
      const branchIdx = parts.indexOf('tree');
      const branch = branchIdx > 1 && parts[branchIdx + 1] ? parts[branchIdx + 1] : DEFAULT_BRANCH;
      return {
        author: parts.length === 2 ? author : `${author}/${repo}`,
        url: buildRawUrl('github', author, repo, branch),
      };
    }

    if ((host === 'codeberg.org' || host === 'bitbucket.org' || host === 'gitlab.com') && parts.length >= 2) {
      const [author, repo] = parts;
      const hostKind: SourceHost =
        host === 'codeberg.org' ? 'codeberg' : host === 'bitbucket.org' ? 'bitbucket' : 'gitlab';
      return {
        author: `${author}@${Object.keys(HOST_SUFFIXES).find(k => HOST_SUFFIXES[k] === hostKind)}`,
        url: buildRawUrl(hostKind, author, repo),
      };
    }

    const baseUrl = isManifest ? trimmed.replace(/\/manifest\.json$/i, '') : trimmed;
    return {
      author: host,
      url: baseUrl,
      manifestUrl: isManifest ? trimmed : `${baseUrl}/manifest.json`,
    };
  }

  // Shorthand "author@cb" or "author/repo" or "author"
  const atParts = trimmed.split('@');
  if (atParts.length === 2 && HOST_SUFFIXES[atParts[1].toLowerCase()]) {
    const hostKind = HOST_SUFFIXES[atParts[1].toLowerCase()];
    const author = atParts[0].trim();
    return {
      author: `${author}@${atParts[1].toLowerCase()}`,
      url: buildRawUrl(hostKind, author, 'vega-providers'),
    };
  }

  if (trimmed.includes('/')) {
    const [author, repo] = trimmed.split('/');
    if (!author || !repo) throw new Error('Invalid author/repo format');
    return {
      author: `${author}/${repo}`,
      url: buildRawUrl('github', author, repo),
    };
  }

  // Official Lumeo shorthand aliases ("lumeo", "lumeo-org", "lumeo-providers", "lumeo-plugins")
  const normalizedAlias = trimmed.toLowerCase();
  if (
    normalizedAlias === 'lumeo' ||
    normalizedAlias === 'lumeo-org' ||
    normalizedAlias === 'lumeo-providers'
  ) {
    return {
      author: 'Tempomailusa/lumeo-providers',
      url: buildRawUrl('github', 'Tempomailusa', 'lumeo-providers'),
    };
  }
  if (normalizedAlias === 'lumeo-plugins') {
    return {
      author: 'Tempomailusa/lumeo-plugins',
      url: buildRawUrl('github', 'Tempomailusa', 'lumeo-plugins'),
    };
  }

  // Plain GitHub username (e.g. Tempomailusa or vega-org or Zenda-Cross)
  // Default repository check uses vega-providers for standard Vega compatibility;
  // ExtensionManager also falls back to lumeo-providers when manifest is absent.
  return {
    author: trimmed,
    url: buildRawUrl('github', trimmed, DEFAULT_REPOS[1]),
  };
};
