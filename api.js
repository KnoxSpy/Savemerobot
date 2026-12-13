import { state } from './state.js';
import { initDataRaw } from './tg.js';

const inflight = new Map();

async function request(method, url, body, { timeout = 12000, retry = 1 } = {}) {
  const key = method === 'GET' ? url : null;
  if (key && inflight.has(key)) return inflight.get(key);

  const run = async (attempt) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        method,
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'x-tg-init-data': initDataRaw() },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
        keepalive: method !== 'GET'
      });
      if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
      return await res.json();
    } catch (e) {
      if (attempt < retry && (!e.status || e.status >= 500)) { await new Promise(r => setTimeout(r, 400)); return run(attempt + 1); }
      throw e;
    } finally { clearTimeout(timer); }
  };

  const p = run(0);
  if (key) { inflight.set(key, p); p.finally(() => inflight.delete(key)).catch(() => {}); }
  return p;
}

const uid = () => encodeURIComponent(state.user.id || '');

export const videos = (p) => request('POST', '/api/videos', { userId: state.user.id, ...p });
export const video = (id) => request('GET', `/api/video/${encodeURIComponent(id)}`);
export const search = (q) => request('GET', `/api/search?q=${encodeURIComponent(q || '')}`);
export const me = () => request('GET', `/api/me?userId=${uid()}`);
export const userVideos = (type) => request('GET', `/api/user/videos?userId=${uid()}&type=${type}`);
export const notifications = () => request('GET', `/api/notifications?userId=${uid()}`);
export const readNotifications = () => request('POST', '/api/notifications/read', { userId: state.user.id });
export const saveSettings = (s) => request('POST', '/api/user/settings', { userId: state.user.id, ...s });
export const setLang = (lang) => request('POST', '/api/user/lang', { userId: state.user.id, lang });
export const like = (videoId, isLiked) => request('POST', '/api/video/like', { videoId, isLiked, userId: String(state.user.id), username: state.user.username }, { retry: 0 });
export const view = (videoId) => request('POST', '/api/video/view', { videoId, userId: String(state.user.id) }, { retry: 0 });
export const save = (videoId, isSaved) => request('POST', '/api/video/save', { videoId, isSaved, userId: String(state.user.id) }, { retry: 0, timeout: 20000 });
export const report = (videoId) => request('POST', '/api/video/report', { videoId, userId: String(state.user.id), username: state.user.username }, { retry: 0 });
