import {create} from 'zustand';
import {appStorage, progressStorage} from '../storage/mmkv';
import {useProfilesStore} from '../storage/profilesStore';
import {settingsStorage} from '../storage/settingsStore';

export interface SavedTitle {
  link: string;
  title: string;
  poster: string;
  provider: string;
  type?: string;
  year?: string;
  rating?: string;
  addedAt: number;
}

export interface CustomCollection {
  id: string;
  name: string;
  pinnedToHome: boolean;
  itemLinks: string[];
  createdAt: number;
}

export interface HistoryEntry {
  link: string;
  episodeLink?: string;
  episodeTitle?: string;
  title: string;
  poster: string;
  provider: string;
  type?: string;
  position: number;
  duration: number;
  watched: boolean;
  updatedAt: number;
}

export interface FollowedShowItem {
  link: string;
  title: string;
  poster: string;
  provider: string;
  knownEpisodeCount: number;
  lastCheckedAt: number;
  hasNewEpisode?: boolean;
}

const pKey = (base: string) => {
  const pid = useProfilesStore.getState().activeProfileId || 'main';
  return `lumeo.${pid}.${base}`;
};

let pendingHistoryPersist: {key: string; data: HistoryEntry[]} | null = null;
let historyPersistTimer: ReturnType<typeof setTimeout> | null = null;
const scheduleHistoryPersist = (key: string, data: HistoryEntry[]) => {
  pendingHistoryPersist = {key, data};
  if (historyPersistTimer) return;
  historyPersistTimer = setTimeout(() => {
    historyPersistTimer = null;
    if (pendingHistoryPersist) {
      const snap = pendingHistoryPersist;
      pendingHistoryPersist = null;
      progressStorage.setJson(snap.key, snap.data);
    }
  }, 1500);
};

interface LibraryState {
  profileId: string;
  saved: SavedTitle[];
  collections: CustomCollection[];
  history: HistoryEntry[];
  followed: FollowedShowItem[];
  watchedLinks: Record<string, boolean>;
  reloadForActiveProfile: () => void;
  toggleSaved: (item: Omit<SavedTitle, 'addedAt'>) => boolean;
  isSaved: (link: string) => boolean;
  createCollection: (name: string, pinnedToHome?: boolean) => CustomCollection;
  togglePinCollection: (id: string) => void;
  toggleItemInCollection: (collectionId: string, link: string) => void;
  deleteCollection: (id: string) => void;
  recordProgress: (entry: Omit<HistoryEntry, 'updatedAt' | 'watched'>) => void;
  markWatched: (link: string, watched: boolean, title?: string, poster?: string, provider?: string) => void;
  markBulkWatched: (links: string[], watched: boolean) => void;
  isWatched: (link: string) => boolean;
  clearHistory: () => void;
  toggleFollow: (item: Omit<FollowedShowItem, 'lastCheckedAt' | 'knownEpisodeCount'>, episodeCount?: number) => boolean;
  isFollowed: (link: string) => boolean;
  updateFollowedStatus: (link: string, knownEpisodeCount: number, hasNewEpisode: boolean) => void;
  clearFollowedBadge: (link: string) => void;
  restoreBackup: (data: {
    saved?: SavedTitle[];
    collections?: CustomCollection[];
    history?: HistoryEntry[];
  }) => void;
}

const loadState = () => {
  const profileId = useProfilesStore.getState().activeProfileId || 'main';
  return {
    profileId,
    saved: appStorage.getJson<SavedTitle[]>(pKey('saved')) || [],
    collections: appStorage.getJson<CustomCollection[]>(pKey('collections')) || [],
    history: progressStorage.getJson<HistoryEntry[]>(pKey('history')) || [],
    followed: appStorage.getJson<FollowedShowItem[]>(pKey('followed')) || [],
    watchedLinks: progressStorage.getJson<Record<string, boolean>>(pKey('watched')) || {},
  };
};

export const useLibraryStore = create<LibraryState>((set, get) => ({
  ...loadState(),

  reloadForActiveProfile: () => set(loadState()),

  toggleSaved: item => {
    const exists = get().saved.some(s => s.link === item.link);
    const next = exists
      ? get().saved.filter(s => s.link !== item.link)
      : [{...item, addedAt: Date.now()}, ...get().saved];
    appStorage.setJson(pKey('saved'), next);
    set({saved: next});
    return !exists;
  },

  isSaved: link => get().saved.some(s => s.link === link),

  createCollection: (name, pinnedToHome = false) => {
    const col: CustomCollection = {
      id: `col_${Date.now()}`,
      name: name.trim() || 'Playlist',
      pinnedToHome,
      itemLinks: [],
      createdAt: Date.now(),
    };
    const next = [...get().collections, col];
    appStorage.setJson(pKey('collections'), next);
    set({collections: next});
    return col;
  },

  togglePinCollection: id => {
    const next = get().collections.map(c =>
      c.id === id ? {...c, pinnedToHome: !c.pinnedToHome} : c,
    );
    appStorage.setJson(pKey('collections'), next);
    set({collections: next});
  },

  toggleItemInCollection: (collectionId, link) => {
    const next = get().collections.map(c => {
      if (c.id !== collectionId) return c;
      const has = c.itemLinks.includes(link);
      return {
        ...c,
        itemLinks: has ? c.itemLinks.filter(l => l !== link) : [...c.itemLinks, link],
      };
    });
    appStorage.setJson(pKey('collections'), next);
    set({collections: next});
  },

  deleteCollection: id => {
    const next = get().collections.filter(c => c.id !== id);
    appStorage.setJson(pKey('collections'), next);
    set({collections: next});
  },

  recordProgress: entry => {
    const ratio = entry.duration > 0 ? entry.position / entry.duration : 0;
    const watched = ratio >= 0.9;
    const key = entry.episodeLink || entry.link;
    const prevWatched = get().watchedLinks;
    const watchedChanged = watched && !prevWatched[key];
    const watchedLinks = watchedChanged ? {...prevWatched, [key]: true} : prevWatched;

    const fullEntry: HistoryEntry = {
      ...entry,
      watched,
      updatedAt: Date.now(),
    };
    const filtered = get().history.filter(
      h => (h.episodeLink || h.link) !== key,
    );
    const next = [fullEntry, ...filtered].slice(0, 200);
    scheduleHistoryPersist(pKey('history'), next);
    if (watchedChanged) {
      progressStorage.setJson(pKey('watched'), watchedLinks);
    }
    set(watchedChanged ? {history: next, watchedLinks} : {history: next});
    if (watched && settingsStorage.isAutoCleanWatchedDownloads()) {
      try {
        const {useDownloadStore} = require('../downloader/downloadStore');
        void useDownloadStore.getState().cleanWatchedDownloads(watchedLinks);
      } catch {}
    }
  },

  markWatched: (link, watched, title, poster, provider) => {
    const watchedLinks = {...get().watchedLinks};
    if (watched) watchedLinks[link] = true;
    else delete watchedLinks[link];
    progressStorage.setJson(pKey('watched'), watchedLinks);

    let history = get().history.map(h =>
      h.link === link || h.episodeLink === link ? {...h, watched} : h,
    );
    if (watched && title && !history.some(h => h.link === link || h.episodeLink === link)) {
      history = [
        {
          link,
          title,
          poster: poster || '',
          provider: provider || '',
          position: 1,
          duration: 1,
          watched: true,
          updatedAt: Date.now(),
        },
        ...history,
      ].slice(0, 200);
    }
    progressStorage.setJson(pKey('history'), history);
    set({watchedLinks, history});
    if (watched && settingsStorage.isAutoCleanWatchedDownloads()) {
      try {
        const {useDownloadStore} = require('../downloader/downloadStore');
        void useDownloadStore.getState().cleanWatchedDownloads(watchedLinks);
      } catch {}
    }
  },

  markBulkWatched: (links, watched) => {
    const watchedLinks = {...get().watchedLinks};
    for (const l of links) {
      if (watched) watchedLinks[l] = true;
      else delete watchedLinks[l];
    }
    progressStorage.setJson(pKey('watched'), watchedLinks);
    set({watchedLinks});
  },

  isWatched: link => Boolean(get().watchedLinks[link]),

  clearHistory: () => {
    progressStorage.setJson(pKey('history'), []);
    set({history: []});
  },

  toggleFollow: (item, episodeCount = 0) => {
    const exists = get().followed.some(f => f.link === item.link);
    const next = exists
      ? get().followed.filter(f => f.link !== item.link)
      : [
          {
            ...item,
            knownEpisodeCount: episodeCount,
            lastCheckedAt: Date.now(),
          },
          ...get().followed,
        ];
    appStorage.setJson(pKey('followed'), next);
    set({followed: next});
    return !exists;
  },

  isFollowed: link => get().followed.some(f => f.link === link),

  updateFollowedStatus: (link, knownEpisodeCount, hasNewEpisode) => {
    const next = get().followed.map(f =>
      f.link === link
        ? {...f, knownEpisodeCount, hasNewEpisode, lastCheckedAt: Date.now()}
        : f,
    );
    appStorage.setJson(pKey('followed'), next);
    set({followed: next});
  },

  clearFollowedBadge: link => {
    const next = get().followed.map(f =>
      f.link === link ? {...f, hasNewEpisode: false} : f,
    );
    appStorage.setJson(pKey('followed'), next);
    set({followed: next});
  },

  restoreBackup: data => {
    const cur = get();
    let nextSaved = cur.saved;
    if (Array.isArray(data.saved)) {
      const seen = new Set(cur.saved.map(s => s.link));
      const merged = [...cur.saved];
      for (const s of data.saved) {
        if (s?.link && !seen.has(s.link)) {
          seen.add(s.link);
          merged.push(s);
        }
      }
      nextSaved = merged;
      appStorage.setJson(pKey('saved'), nextSaved);
    }
    let nextCols = cur.collections;
    if (Array.isArray(data.collections)) {
      const seen = new Set(cur.collections.map(c => c.id));
      const merged = [...cur.collections];
      for (const c of data.collections) {
        if (c?.id && !seen.has(c.id)) {
          seen.add(c.id);
          merged.push(c);
        }
      }
      nextCols = merged;
      appStorage.setJson(pKey('collections'), nextCols);
    }
    let nextHist = cur.history;
    if (Array.isArray(data.history)) {
      const seen = new Set(cur.history.map(h => h.episodeLink || h.link));
      const merged = [...cur.history];
      for (const h of data.history) {
        const k = h?.episodeLink || h?.link;
        if (k && !seen.has(k)) {
          seen.add(k);
          merged.push(h);
        }
      }
      nextHist = merged.slice(0, 200);
      progressStorage.setJson(pKey('history'), nextHist);
    }
    set({saved: nextSaved, collections: nextCols, history: nextHist});
  },
}));
