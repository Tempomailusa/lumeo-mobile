import {providerManager} from '../providers/providerManager';
import {settingsStorage} from '../storage/settingsStore';
import {useLibraryStore} from './libraryStore';

const INTERVAL_MS: Record<'manual' | '6h' | '12h' | '24h', number> = {
  manual: Number.POSITIVE_INFINITY,
  '6h': 6 * 60 * 60 * 1000,
  '12h': 12 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
};

let runningCheck = false;

export const checkFollowedShowsForUpdates = async (
  force = false,
): Promise<{checked: number; newEpisodes: number}> => {
  if (runningCheck) return {checked: 0, newEpisodes: 0};

  const interval = settingsStorage.getFollowedCheckInterval();
  if (!force) {
    if (interval === 'manual') return {checked: 0, newEpisodes: 0};
    const last = settingsStorage.getLastFollowedCheckAt();
    if (Date.now() - last < INTERVAL_MS[interval]) {
      return {checked: 0, newEpisodes: 0};
    }
  }

  const lib = useLibraryStore.getState();
  if (lib.followed.length === 0) {
    settingsStorage.setLastFollowedCheckAt(Date.now());
    return {checked: 0, newEpisodes: 0};
  }

  runningCheck = true;
  let checked = 0;
  let newEpisodes = 0;

  try {
    for (const show of lib.followed) {
      if (!show.provider || !show.link) continue;
      try {
        const meta = await providerManager.getMetaData({
          providerValue: show.provider,
          link: show.link,
        });
        const count =
          meta.linkList?.reduce(
            (sum, g) => sum + (g.directLinks?.length || 0),
            0,
          ) || show.knownEpisodeCount;
        const hasNew = count > show.knownEpisodeCount;
        if (hasNew) newEpisodes += 1;
        useLibraryStore
          .getState()
          .updateFollowedStatus(show.link, Math.max(count, show.knownEpisodeCount), hasNew || Boolean(show.hasNewEpisode));
        checked += 1;
      } catch {
        // Skip temporary provider timeout silently
      }
    }
    settingsStorage.setLastFollowedCheckAt(Date.now());
  } finally {
    runningCheck = false;
  }

  return {checked, newEpisodes};
};
