import {storage} from './mmkv';
import {debugFactory} from '../utils/debug';
const log = debugFactory('xcloudStore');

const STORE_KEY = 'user.xcloud';
const STARS_KEY = 'user.xcloud.stars';

let memoryCache: any = null;
let memoryLoaded = false;
let starTitlesMemory: string[] | null = null;

// Sample
// const data = {
//   titles: [],
//   titleMap: {},
//   newTitles: [],
//   recentTitles: [],
//   starTitles: [],
//   cacheTime: 1755052925902
// };

export const saveStarTitles = (starTitles: string[]) => {
  const safeStars = Array.isArray(starTitles) ? starTitles : [];
  starTitlesMemory = safeStars;
  if (memoryCache) {
    memoryCache.starTitles = safeStars;
  }
  try {
    storage.set(STARS_KEY, JSON.stringify(safeStars));
  } catch (e) {
    log.info('saveStarTitles error:', e);
  }
};

export const getStarTitles = (): string[] => {
  if (starTitlesMemory !== null) {
    return starTitlesMemory;
  }
  const rawStars = storage.getString(STARS_KEY);
  if (rawStars) {
    try {
      const parsed = JSON.parse(rawStars);
      if (Array.isArray(parsed)) {
        starTitlesMemory = parsed;
        return parsed;
      }
    } catch {}
  }
  const fallback = getXcloudData()?.starTitles;
  const resolved = Array.isArray(fallback) ? fallback : [];
  starTitlesMemory = resolved;
  return resolved;
};

export const saveXcloudData = (data: any, userKey?: string) => {
  log.info('saveXcloudData');
  if (!data) {
    return;
  }
  const toSave = Object.assign({}, data);
  toSave.cacheTime = new Date().getTime();
  if (userKey) {
    toSave.userKey = userKey;
  }
  if (toSave.titleMap) {
    delete toSave.titleMap;
  }
  if (Array.isArray(toSave.starTitles)) {
    starTitlesMemory = toSave.starTitles;
    try {
      storage.set(STARS_KEY, JSON.stringify(toSave.starTitles));
    } catch {}
  }
  memoryCache = toSave;
  memoryLoaded = true;
  try {
    storage.set(STORE_KEY, JSON.stringify(toSave));
  } catch (e) {
    log.info('saveXcloudData error:', e);
  }
};

export const getXcloudData = (userKey?: string): any => {
  if (!memoryLoaded) {
    const data = storage.getString(STORE_KEY);
    memoryLoaded = true;
    if (data) {
      try {
        memoryCache = JSON.parse(data) as any;
      } catch {
        memoryCache = null;
      }
    }
  }
  if (!memoryCache) {
    return null;
  }
  if (userKey && memoryCache.userKey && memoryCache.userKey !== userKey) {
    return null;
  }
  if (starTitlesMemory !== null) {
    memoryCache.starTitles = starTitlesMemory;
  } else {
    const rawStars = storage.getString(STARS_KEY);
    if (rawStars) {
      try {
        const parsed = JSON.parse(rawStars);
        if (Array.isArray(parsed)) {
          starTitlesMemory = parsed;
          memoryCache.starTitles = parsed;
        }
      } catch {}
    }
  }
  return memoryCache;
};

export const clearXcloudData = () => {
  const starTitles = getStarTitles();
  memoryCache = {starTitles};
  memoryLoaded = true;
  starTitlesMemory = starTitles;
  storage.set(STORE_KEY, JSON.stringify({starTitles}));
  try {
    storage.set(STARS_KEY, JSON.stringify(starTitles));
    storage.delete('user.account_tier');
    storage.delete('user.account_tier_owner');
  } catch {}
};

export const isxCloudDataValid = (data: any) => {
  if (!data || !Array.isArray(data.titles) || data.titles.length === 0) {
    return false;
  }
  const {cacheTime} = data;

  if (!cacheTime) {
    return false;
  }

  // Cache 15 days
  return new Date().getTime() - cacheTime < 15 * 24 * 60 * 1000;
};
