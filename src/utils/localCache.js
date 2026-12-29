import RNFS from 'react-native-fs';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_DIR = `${RNFS.DocumentDirectoryPath}/chatapp_cache`;
const MAX_CACHED_MESSAGES_PER_CHAT = 200;

// In-memory mirrors for instant 0ms reads
const memoryCache = new Map();
const pendingWrites = new Map();
let dirReadyPromise = null;

const sanitizeKey = (key) => String(key || '').replace(/[^a-zA-Z0-9_-]/g, '_');

const ensureCacheDir = () => {
  if (!dirReadyPromise) {
    dirReadyPromise = RNFS.exists(CACHE_DIR)
      .then((exists) => (exists ? true : RNFS.mkdir(CACHE_DIR)))
      .catch(() => true);
  }
  return dirReadyPromise;
};

const getFilePath = (key) => `${CACHE_DIR}/${sanitizeKey(key)}.json`;

const scheduleFileWrite = (key, rawValue, debounceMs = 150) => {
  const existing = pendingWrites.get(key);
  if (existing) {
    clearTimeout(existing);
  }
  const timer = setTimeout(async () => {
    pendingWrites.delete(key);
    try {
      await ensureCacheDir();
      await RNFS.writeFile(getFilePath(key), rawValue, 'utf8');
    } catch (err) {
      console.log('localCache write error:', key, err?.message);
    }
  }, debounceMs);
  pendingWrites.set(key, timer);
};

/**
 * Fast RNFS-backed storage adapter for Zustand `persist`.
 * - No Android SQLite 2 MB CursorWindow limit (safe for base64 avatars/groups/call history)
 * - In-memory read mirror for instant access
 * - Debounced writes to avoid blocking the JS thread during rapid updates
 * - One-time migration from legacy AsyncStorage
 */
export const zustandFileStorage = {
  getItem: async (name) => {
    if (memoryCache.has(name)) {
      return memoryCache.get(name);
    }

    const filePath = getFilePath(name);
    try {
      await ensureCacheDir();
      const exists = await RNFS.exists(filePath);
      if (exists) {
        const raw = await RNFS.readFile(filePath, 'utf8');
        memoryCache.set(name, raw);
        return raw;
      }
    } catch (err) {
      console.log('localCache read error:', name, err?.message);
    }

    // One-time fallback migration from legacy AsyncStorage
    try {
      const legacy = await AsyncStorage.getItem(name);
      if (legacy != null) {
        memoryCache.set(name, legacy);
        scheduleFileWrite(name, legacy, 0);
        AsyncStorage.removeItem(name).catch(() => {});
        return legacy;
      }
    } catch (legacyErr) {
      const msg = legacyErr?.message || '';
      if (msg.includes('CursorWindow') || msg.includes('Row too big')) {
        AsyncStorage.removeItem(name).catch(() => {});
      }
    }

    return null;
  },

  setItem: async (name, value) => {
    memoryCache.set(name, value);
    scheduleFileWrite(name, value, 150);
  },

  removeItem: async (name) => {
    memoryCache.delete(name);
    const existing = pendingWrites.get(name);
    if (existing) {
      clearTimeout(existing);
      pendingWrites.delete(name);
    }
    try {
      const filePath = getFilePath(name);
      if (await RNFS.exists(filePath)) {
        await RNFS.unlink(filePath);
      }
    } catch {}
    AsyncStorage.removeItem(name).catch(() => {});
  },
};

/**
 * Synchronous in-memory read for instant 0ms message rendering on chat open.
 */
export function getCachedMessagesSync(conversationId) {
  if (!conversationId) return null;
  const cached = memoryCache.get(`msgs_${conversationId}`);
  return Array.isArray(cached) ? cached : null;
}

/**
 * Per-conversation decrypted message cache (in-memory + RNFS disk).
 * Loads cached messages immediately on chat open (0ms) while fresh messages sync in background.
 */
export async function getCachedMessages(conversationId) {
  if (!conversationId) return null;
  const key = `msgs_${conversationId}`;

  if (memoryCache.has(key)) {
    return memoryCache.get(key);
  }

  try {
    await ensureCacheDir();
    const filePath = getFilePath(key);
    if (await RNFS.exists(filePath)) {
      const raw = await RNFS.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryCache.set(key, parsed);
        return parsed;
      }
    }
  } catch (err) {
    console.log('getCachedMessages error:', err?.message);
  }
  return null;
}

export function setCachedMessages(conversationId, messages) {
  if (!conversationId || !Array.isArray(messages)) return;
  const key = `msgs_${conversationId}`;
  const trimmed =
    messages.length > MAX_CACHED_MESSAGES_PER_CHAT
      ? messages.slice(-MAX_CACHED_MESSAGES_PER_CHAT)
      : messages;
  memoryCache.set(key, trimmed);
  try {
    scheduleFileWrite(key, JSON.stringify(trimmed), 200);
  } catch {}
}

export async function clearAllLocalCaches() {
  memoryCache.clear();
  pendingWrites.forEach((timer) => clearTimeout(timer));
  pendingWrites.clear();
  try {
    if (await RNFS.exists(CACHE_DIR)) {
      await RNFS.unlink(CACHE_DIR);
    }
    dirReadyPromise = null;
  } catch {}
}
