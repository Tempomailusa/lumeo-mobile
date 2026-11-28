export interface ProviderSource {
  author: string;
  url: string;
  manifestUrl?: string;
  isDefault?: boolean;
  addedAt?: number;
}

export interface ProviderExtension {
  value: string;
  display_name: string;
  version: string;
  icon?: string;
  type?: string;
  description?: string;
  highlights?: string[];
  disabled?: boolean;
  adult?: boolean;
  hasSettings?: boolean;
  path?: string;
  source: ProviderSource;
  installed?: boolean;
  installedVersion?: string;
}

export interface ProviderModule {
  value: string;
  sourceAuthor?: string;
  version: string;
  modules: {
    posts: string;
    meta: string;
    stream: string;
    catalog: string;
    episodes?: string;
    settings?: string;
  };
  cachedAt: number;
}

export interface Catalog {
  title: string;
  filter: string;
}

export interface Post {
  title: string;
  link: string;
  image: string;
  provider?: string;
  tag?: string;
  cornerTag?: string;
  rating?: string;
  year?: string;
  preview?: string | {url: string; type?: 'video' | 'gif' | 'image'; headers?: Record<string, string>};
  previewVideo?: string;
  previewGif?: string;
}

export interface SkipInterval {
  title?: string;
  from: number;
  to: number;
}

export interface StreamDrm {
  type: 'widevine' | 'playready' | 'clearkey' | 'fairplay';
  licenseServer?: string;
  headers?: Record<string, string>;
  clearKeys?: Record<string, string>;
}

export interface TextTrackItem {
  title: string;
  language: string;
  type: string;
  uri: string;
}

export interface Stream {
  server: string;
  link: string;
  type: string;
  quality?: string;
  tag?: string;
  tags?: string[];
  subtitles?: TextTrackItem[];
  headers?: Record<string, string>;
  drm?: StreamDrm;
  skip?: SkipInterval[];
}

export interface DirectLink {
  title: string;
  link: string;
  type?: 'movie' | 'series';
  description?: string;
  image?: string;
  skip?: SkipInterval[];
}

export interface LinkGroup {
  title: string;
  quality?: string;
  episodesLink?: string;
  directLinks?: DirectLink[];
}

export interface EpisodeLink {
  id?: string;
  title: string;
  link: string;
  description?: string;
  image?: string;
  skip?: SkipInterval[];
}

export interface MediaInfo {
  title: string;
  image: string;
  poster?: string;
  logo?: string;
  synopsis: string;
  imdbId?: string;
  tmdbId?: number | string;
  type: string;
  webUrl?: string;
  tags?: string[];
  cast?: string[];
  rating?: string;
  trailerUrl?: string;
  linkList: LinkGroup[];
}

export type SettingsField =
  | {key: string; label: string; description?: string; type: 'text'; placeholder?: string; defaultValue?: string}
  | {key: string; label: string; description?: string; type: 'toggle'; defaultValue?: boolean}
  | {key: string; label: string; description?: string; type: 'select'; options: {label: string; value: string}[]; defaultValue?: string}
  | {key: string; label: string; description?: string; type: 'multiselect'; options: {label: string; value: string}[]; defaultValue?: string[]}
  | {key: string; label: string; description?: string; type: 'number'; min?: number; max?: number; step?: number; defaultValue?: number}
  | {key: string; label: string; description?: string; type: 'button'; buttonLabel?: string};

export interface OpenWebViewOptions {
  title?: string;
  description?: string;
  headers?: Record<string, string>;
  waitForCookie?: string;
  force?: boolean;
  timeoutMs?: number;
  injectedJavaScript?: string;
}

export interface OpenWebViewResult {
  data: string;
  cookies: string;
  cookie?: string;
  cookieMap: Record<string, string>;
  userAgent: string;
  url: string;
  expires?: number;
}
