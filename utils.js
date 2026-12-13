import { state, store } from './state.js';
import { t } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmtNum(n) {
  n = Number(n) || 0;
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return String(n);
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function timeAgo(ts) {
  const s = Math.max(0, (Date.now() - (ts || 0)) / 1000);
  if (s < 60) return t('t_now');
  if (s < 3600) return `${Math.floor(s / 60)}${t('t_m')}`;
  if (s < 86400) return `${Math.floor(s / 3600)}${t('t_h')}`;
  return `${Math.floor(s / 86400)}${t('t_d')}`;
}

export const DEFAULT_AVATAR = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#2a2a30"/><circle cx="32" cy="25" r="11" fill="#6a6a75"/><path d="M10 60c0-13 9.8-21 22-21s22 8 22 21" fill="#6a6a75"/></svg>'
);
export function avatarSrc(url) {
  return !url || /via\.placeholder\.com/.test(url) ? DEFAULT_AVATAR : url;
}
export const avatarImg = (url, size, alt = '') =>
  `<img class="avatar" width="${size}" height="${size}" loading="lazy" decoding="async" alt="${esc(alt)}" src="${esc(avatarSrc(url))}" data-av>`;

// A broken profile photo falls back to the default avatar (capture phase: error events do not bubble).
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img && img.tagName === 'IMG' && img.hasAttribute('data-av') && img.src !== DEFAULT_AVATAR) img.src = DEFAULT_AVATAR;
}, true);

// ---- verified accounts ----
const isOfficial = (name, id) => {
  const n = String(name || '').toLowerCase();
  return n.includes('reelsuploder') || n.includes('reelsuploader') || id === 'reelsuploder' || id === '-1002241516027';
};
export const isVerified = (name, id) => isOfficial(name, id) || String(name || '').toLowerCase().replace('@', '') === 'spy_ofc';
export const isOfficialAccount = isOfficial;
export const vbadge = (on) => on ? '<span class="vbadge" aria-label="Verified"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>' : '';

// Caption text from the admin panel (the "ad"): links, mentions, **bold**.
export function formatCaption(text) {
  if (!text) return '';
  if (/<a |<strong|<b>/.test(text)) return text; // already HTML from the server (admin ad)
  let out = esc(text);
  out = out.replace(/(https?:\/\/[^\s<]+)/g, u => `<a href="${u}" target="_blank" rel="noopener" class="caption-link">${u}</a>`);
  out = out.replace(/@([a-zA-Z0-9_]{5,32})/g, (m, u) => `<a href="https://t.me/${u}" target="_blank" rel="noopener" class="caption-link">${m}</a>`);
  return out.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
}

// ---- seen videos (bounded list) ----
export const seenList = () => store.get('seen_videos', []);
export function seenAdd(id) {
  id = String(id);
  const list = seenList();
  if (list.includes(id)) return;
  list.push(id);
  store.set('seen_videos', list.slice(-200));
}
export const seenClear = () => store.set('seen_videos', []);

export function debounce(fn, ms) { let tm; return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); }; }

export const displayName = (v) => v.uploaderName || '@reelsuploder';
export const isHandle = (name) => /^@[A-Za-z0-9_]{4,32}$/.test(String(name || ''));
export const shareUrl = (id) => `https://t.me/SnapSavingBot/reels?startapp=${id}`;
