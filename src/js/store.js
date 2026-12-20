/**
 * Local privacy-first persistence:
 * - localStorage for ritual state, preferences, incense timer, lamps, chant count & ledger
 * - IndexedDB for user-imported Buddhist chant audio files (MP3/WAV/M4A/OGG)
 */

const STORAGE_KEY = 'lotus_sanctuary_state_v1';
const DB_NAME = 'lotus_sanctuary_audio_db';
const DB_VERSION = 1;
const AUDIO_STORE = 'tracks';

const DEFAULT_STATE = {
  templeId: 'green-tara',
  lighting: 'night',
  useMoonBlocks: true,
  chantInstrument: 'mokugyo',
  masterVolume: 0.65,
  rainVolume: 0,
  selectedTrackId: 'tara-lotus',
  activeIncense: {},
  activeFlowers: {},
  activeBooks: {},
  lamps: {},
  chant: {
    total: 0,
    todayDate: '',
    todayCount: 0
  },
  totals: {
    incenseOfferings: 0,
    lampsLit: 0,
    flowersOffered: 0,
    booksOffered: 0,
    lotsDrawn: 0
  },
  ledger: {
    incense: [],
    lots: []
  }
};

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    const merged = {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      chant: { ...DEFAULT_STATE.chant, ...(parsed.chant || {}) },
      totals: { ...DEFAULT_STATE.totals, ...(parsed.totals || {}) },
      ledger: {
        incense: Array.isArray(parsed?.ledger?.incense) ? parsed.ledger.incense.slice(0, 60) : [],
        lots: Array.isArray(parsed?.ledger?.lots) ? parsed.ledger.lots.slice(0, 60) : []
      },
      activeIncense: parsed.activeIncense || {},
      activeFlowers: parsed.activeFlowers || {},
      activeBooks: parsed.activeBooks || {},
      lamps: parsed.lamps || {}
    };
    if (merged.chant.todayDate !== todayKey()) {
      merged.chant.todayDate = todayKey();
      merged.chant.todayCount = 0;
    }
    return merged;
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode restrictions gracefully
  }
}

export function getTodayKey() {
  return todayKey();
}

export function formatTimestamp(ts) {
  try {
    return new Intl.DateTimeFormat('zh-Hans', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

/* ---------- IndexedDB for custom user Buddhist music files ---------- */

function openAudioDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        db.createObjectStore(AUDIO_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listCustomTracks() {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, 'readonly');
      const req = tx.objectStore(AUDIO_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCustomTrack(file) {
  const db = await openAudioDb();
  const cleanTitle = file.name.replace(/\.[^/.]+$/, '').slice(0, 60) || '自定义佛曲';
  const record = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanTitle,
    subtitle: `本地导入 · ${(file.size / (1024 * 1024)).toFixed(1)} MB`,
    type: 'custom',
    mimeType: file.type || 'audio/mpeg',
    blob: file,
    showMantra: true,
    addedAt: Date.now()
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite');
    tx.objectStore(AUDIO_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return record;
}

export async function deleteCustomTrack(id) {
  const db = await openAudioDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(AUDIO_STORE, 'readwrite');
    tx.objectStore(AUDIO_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
