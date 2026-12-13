// Tiny shared state + event bus (no framework: keeps the app light).
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
export const store = {
  get: load,
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }
};

export const state = {
  user: { id: null, name: '', username: '', photo: '' },
  lang: 'en',
  tab: 'reels',
  videoMap: new Map(),                         // id -> video (shared by feed/search/profile)
  liked: new Set(store.get('liked_ids', [])),
  saved: new Set(store.get('saved_ids', [])),
  prefs: { sound: true, autoNext: false, ...store.get('prefs', {}) },
  settings: { uploadingReels: true, notifications: true },
  unread: 0,
  me: null
};

const bus = new EventTarget();
export const on = (name, fn) => bus.addEventListener(name, e => fn(e.detail));
export const emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));

export function remember(list) { (list || []).forEach(v => state.videoMap.set(String(v.id), v)); }
export function savePrefs() { store.set('prefs', state.prefs); }
export function persistSets() {
  store.set('liked_ids', [...state.liked].slice(-500));
  store.set('saved_ids', [...state.saved].slice(-500));
}
