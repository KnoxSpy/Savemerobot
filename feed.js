// Reels feed: vertical pager, lazy video loading, gestures, scrubbing.
import { state, on, emit, remember, savePrefs } from './state.js';
import * as api from './api.js';
import { $, $$, esc, fmtNum, fmtTime, avatarImg, vbadge, isVerified, formatCaption, seenAdd, seenList, seenClear, displayName } from './utils.js';
import { ic } from './icons.js';
import { t } from './i18n.js';
import { toast } from './ui.js';
import { haptic, startParam } from './tg.js';
import { toggleLike, toggleSave, shareVideo } from './actions.js';
import { openUploaderSheet } from './sheets.js';

const PAGE = 10;
let feed, items = [], active = -1, loadingMore = false, hasMore = true, running = false;
let soundBlocked = false, viewed = new Set(), viewTimer = null, raf = 0, firstReady = false;
let activeLoadTimer = null;
let zoom = { s: 1, x: 0, y: 0 };

const reelEl = (i) => feed.children[i];
const videoEl = (i) => reelEl(i) && reelEl(i).querySelector('video');
const streamUrl = (v) => `/api/video/stream/${encodeURIComponent(v.fileId)}`;

/* ------------------------------------------------------------------ render */
function reelHtml(v, i) {
  const name = displayName(v);
  const verified = isVerified(name, v.uploaderId);
  const liked = state.liked.has(String(v.id));
  const saved = state.saved.has(String(v.id));
  return `
  <article class="reel" data-i="${i}" data-id="${esc(v.id)}">
    <video playsinline webkit-playsinline preload="none" loop disablepictureinpicture disableremoteplayback data-src="${streamUrl(v)}"></video>
    <div class="shade"></div>
    <div class="reel-spinner"></div>
    <div class="flash">${ic('play')}</div>
    <div class="overlay">
      <div class="info">
        <button class="uploader" data-act="uploader" aria-label="${esc(name)}">
          ${avatarImg(v.uploaderPic, 34, name)}
          <span class="name">${esc(name)}</span>${vbadge(verified)}
        </button>
        <div class="caption">${formatCaption(v.caption) || esc(t('no_caption'))}</div>
        <div class="meta">
          <span>${ic('eye')}<b data-views>${fmtNum(v.views)}</b></span>
          ${v.formattedSize && v.formattedSize !== 'Unknown Size' ? `<span>${esc(v.formattedSize)}</span>` : ''}
        </div>
      </div>
      <div class="rail">
        <button class="act like ${liked ? 'liked' : ''}" data-act="like" aria-label="${t('like')}">${ic('heart')}<span data-likes>${fmtNum(v.likes)}</span></button>
        <button class="act" data-act="share" aria-label="${t('share')}">${ic('share')}<span>${t('share')}</span></button>
        <button class="act save ${saved ? 'saved' : ''}" data-act="save" aria-label="${t('save')}">${ic('bookmark')}<span>${saved ? t('saved') : t('save')}</span></button>
        <button class="act" data-act="uploader" aria-label="${t('more')}">${ic('more')}</button>
      </div>
    </div>
    <div class="scrub" data-scrub><div class="track"><div class="bar"></div><div class="knob"></div></div></div>
    <div class="scrub-time"></div>
  </article>`;
}

function appendReels(list) {
  const start = feed.children.length;
  feed.insertAdjacentHTML('beforeend', list.map((v, k) => reelHtml(v, start + k)).join(''));
  for (let i = start; i < feed.children.length; i++) io.observe(feed.children[i]);
}

function refreshReelUI(id) {
  const el = feed.querySelector(`.reel[data-id="${CSS.escape(String(id))}"]`);
  const v = state.videoMap.get(String(id));
  if (!el || !v) return;
  const liked = state.liked.has(String(id)), saved = state.saved.has(String(id));
  const like = el.querySelector('.act.like'), save = el.querySelector('.act.save');
  like.classList.toggle('liked', liked);
  el.querySelector('[data-likes]').textContent = fmtNum(v.likes);
  save.classList.toggle('saved', saved);
  save.querySelector('span').textContent = saved ? t('saved') : t('save');
  const views = el.querySelector('[data-views]'); if (views) views.textContent = fmtNum(v.views);
}

function stateMessage(icon, title, sub, retry) {
  feed.innerHTML = `<div class="state" style="height:100%">${ic(icon)}<h3>${esc(title)}</h3><p>${esc(sub)}</p>${retry ? `<button class="btn" data-act="retry">${t('retry')}</button>` : ''}</div>`;
}

/* ------------------------------------------------------------------ data */
async function fetchPage({ first, reset } = {}) {
  const d = await api.videos({ seenVideos: seenList(), exclude: reset ? [] : items.map(v => v.id), limit: PAGE, first });
  if (d.wasReset) seenClear();
  return d;
}

export async function load({ first, silent } = {}) {
  try {
    const d = await fetchPage({ first, reset: true });
    items = d.videos || [];
    remember(items);
    hasMore = !!d.hasMore;
    active = -1; viewed = new Set();
    pauseAll();
    feed.innerHTML = '';
    if (!items.length) { stateMessage('film', t('no_videos'), t('no_videos_sub')); return false; }
    appendReels(items);
    feed.scrollTop = 0;
    return true;
  } catch (e) {
    if (!silent) stateMessage('wifi', t('conn_error'), t('conn_error_sub'), true);
    return false;
  }
}

async function loadMore() {
  if (loadingMore || !hasMore) return;
  loadingMore = true;
  try {
    const d = await fetchPage();
    const fresh = (d.videos || []).filter(v => !items.some(x => String(x.id) === String(v.id)));
    hasMore = !!d.hasMore && fresh.length > 0;
    if (fresh.length) { items.push(...fresh); remember(fresh); appendReels(fresh); }
  } catch (e) { /* retried on next swipe */ }
  loadingMore = false;
}

export async function refresh() {
  const btn = $('#btnRefresh');
  btn.classList.add('spin'); haptic('light');
  const ok = await load();
  btn.classList.remove('spin');
  if (ok) toast(t('refreshed'));
}

// Open a specific video (from search / notifications / profile / deep link).
export async function openVideo(id) {
  id = String(id);
  const idx = items.findIndex(v => String(v.id) === id);
  if (idx >= 0) { scrollTo(idx); return; }
  let v = state.videoMap.get(id);
  try { v = v || await api.video(id); } catch (e) { toast(t('fail'), 'error'); return; }
  if (v) { remember([v]); }
  await load({ first: id });
}

function scrollTo(i) { feed.scrollTo({ top: i * feed.clientHeight, behavior: 'auto' }); }

/* ------------------------------------------------------------------ playback */
const io = new IntersectionObserver((entries) => {
  entries.forEach(en => {
    if (en.isIntersecting && en.intersectionRatio >= 0.65) setActive(+en.target.dataset.i);
  });
}, { root: null, threshold: [0.65] });

function syncSources(i) {
  for (let k = 0; k < feed.children.length; k++) {
    const v = videoEl(k);
    if (!v) continue;
    const want = k >= i - 1 && k <= i + 2;
    if (want) {
      if (!v.getAttribute('src')) {
        v.src = v.dataset.src;
        v.preload = 'auto';
        v.load();
      }
    } else if (v.getAttribute('src')) {
      v.pause(); v.removeAttribute('src'); v.load();
      v.classList.remove('ready'); reelEl(k).classList.remove('ready');
      resetZoom(v);
    }
  }
}

function setActive(i) {
  if (i === active || i < 0 || i >= feed.children.length) return;
  const prev = videoEl(active);
  if (prev) { prev.pause(); resetZoom(prev); }
  active = i;
  const el = reelEl(i);
  el.classList.add('in');
  syncSources(i);
  watchActiveLoad(i);
  seenAddLater(items[i]);
  if (running) playActive();
  if (i >= items.length - 3) loadMore();
  cancelAnimationFrame(raf); tick();
}

function seenAddLater(v) { if (v) seenAdd(v.id); }

async function playActive() {
  const v = videoEl(active);
  if (!v) return;
  v.loop = !state.prefs.autoNext;
  v.muted = !state.prefs.sound;
  try { await v.play(); }
  catch (e) {
    if (e && e.name === 'NotAllowedError') { v.muted = true; soundBlocked = state.prefs.sound; showUnmute(soundBlocked); try { await v.play(); } catch (_) { /* waits for a tap */ } }
  }
  clearTimeout(viewTimer);
  const id = items[active] && items[active].id;
  if (id && !viewed.has(String(id))) {
    viewTimer = setTimeout(() => {
      if (items[active] && String(items[active].id) === String(id) && !v.paused) {
        viewed.add(String(id));
        api.view(String(id)).catch(() => {});
        const vid = state.videoMap.get(String(id));
        if (vid) { vid.views = (vid.views || 0) + 1; refreshReelUI(id); }
      }
    }, 1500);
  }
}

function pauseAll() { clearTimeout(viewTimer); const v = videoEl(active); if (v) v.pause(); }

export function setRunning(on_) {
  running = on_;
  if (on_) {
    if (active >= 0) { watchActiveLoad(active); playActive(); }
    else if (feed.children.length) setActive(0);
    tick();
  }
  else pauseAll();
}

function showUnmute(show) { $('#unmutePill').classList.toggle('show', !!show); }
function applySoundIcon() { $('#btnSound').innerHTML = ic(state.prefs.sound && !soundBlocked ? 'volume' : 'mute'); }

function unlockSound() {
  if (!soundBlocked || !state.prefs.sound) return;
  soundBlocked = false; showUnmute(false);
  const v = videoEl(active); if (v) v.muted = false;
  applySoundIcon();
}

function toggleSound() {
  if (soundBlocked) { unlockSound(); return; }
  state.prefs.sound = !state.prefs.sound; savePrefs();
  const v = videoEl(active); if (v) v.muted = !state.prefs.sound;
  applySoundIcon(); haptic('select'); emit('prefs:changed');
}

/* smooth progress bar (requestAnimationFrame only while the page is visible) */
let scrubbing = false;
function tick() {
  cancelAnimationFrame(raf);
  const v = videoEl(active), el = reelEl(active);
  if (v && el && v.duration && !scrubbing) paintProgress(el, v.currentTime / v.duration);
  if (running) raf = requestAnimationFrame(tick);
}
function paintProgress(el, ratio) {
  ratio = Math.min(1, Math.max(0, ratio || 0));
  el.querySelector('.bar').style.transform = `scaleX(${ratio})`;
  el.querySelector('.knob').style.left = `${ratio * 100}%`;
}

/* ------------------------------------------------------------------ zoom helpers */
function applyZoom(v) { v.style.transform = zoom.s === 1 ? '' : `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})`; }
function resetZoom(v) { zoom = { s: 1, x: 0, y: 0 }; if (v) { v.style.transition = 'transform .25s var(--ease)'; v.style.transform = ''; setTimeout(() => { v.style.transition = ''; }, 260); } feed.classList.remove('locked'); }

/* ------------------------------------------------------------------ gestures */
function bindGestures() {
  let lastTap = 0, tapTimer = null, suppressClick = false;

  // --- click: single tap = play/pause, double tap = like ---
  feed.addEventListener('click', (e) => {
    const actBtn = e.target.closest('[data-act]');
    if (actBtn) return handleAct(actBtn, e);
    if (e.target.closest('a, .scrub')) return;
    const reel = e.target.closest('.reel');
    if (!reel || +reel.dataset.i !== active) return;
    if (suppressClick) { suppressClick = false; return; }
    unlockSound();

    const v = videoEl(active);
    if (zoom.s > 1) { resetZoom(v); return; }
    const now = Date.now();
    if (now - lastTap < 280) {
      clearTimeout(tapTimer); lastTap = 0;
      const rect = reel.getBoundingClientRect();
      burstHeart(reel, e.clientX - rect.left, e.clientY - rect.top);
      toggleLike(reel.dataset.id, true);
    } else {
      lastTap = now;
      tapTimer = setTimeout(() => togglePlay(), 270);
    }
  });

  // --- long press = 2x speed, pinch = zoom ---
  let lpTimer = null, lpOn = false, pinch = null, pan = null;
  feed.addEventListener('touchstart', (e) => {
    const reel = e.target.closest('.reel');
    if (!reel || +reel.dataset.i !== active || e.target.closest('.rail, .info, .scrub')) return;
    const v = videoEl(active);
    if (e.touches.length === 2) {
      clearTimeout(lpTimer);
      pinch = { d: dist(e.touches), s: zoom.s };
      feed.classList.add('locked');
    } else if (e.touches.length === 1) {
      if (zoom.s > 1) pan = { x: e.touches[0].clientX - zoom.x, y: e.touches[0].clientY - zoom.y };
      lpTimer = setTimeout(() => {
        if (zoom.s > 1) return;
        lpOn = true; suppressClick = true;
        v.playbackRate = 2; $('#speedChip').classList.add('show'); haptic('medium');
      }, 380);
    }
  }, { passive: true });

  feed.addEventListener('touchmove', (e) => {
    clearTimeout(lpTimer);
    const v = videoEl(active);
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      zoom.s = Math.min(4, Math.max(1, pinch.s * dist(e.touches) / pinch.d));
      applyZoom(v);
    } else if (pan && zoom.s > 1 && e.touches.length === 1) {
      e.preventDefault();
      const max = (zoom.s - 1) * 160;
      zoom.x = clamp(e.touches[0].clientX - pan.x, -max * 2, max * 2);
      zoom.y = clamp(e.touches[0].clientY - pan.y, -max * 3, max * 3);
      applyZoom(v);
    }
  }, { passive: false });

  const endTouch = (e) => {
    clearTimeout(lpTimer);
    const v = videoEl(active);
    if (lpOn) { lpOn = false; if (v) v.playbackRate = 1; $('#speedChip').classList.remove('show'); setTimeout(() => { suppressClick = false; }, 60); }
    if (e.touches.length < 2) pinch = null;
    if (e.touches.length === 0) { pan = null; if (zoom.s < 1.06) resetZoom(v); else feed.classList.add('locked'); }
  };
  feed.addEventListener('touchend', endTouch, { passive: true });
  feed.addEventListener('touchcancel', endTouch, { passive: true });

  // --- scrub bar ---
  feed.addEventListener('pointerdown', (e) => {
    const bar = e.target.closest('[data-scrub]');
    if (!bar) return;
    const reel = bar.closest('.reel'); if (+reel.dataset.i !== active) return;
    const v = videoEl(active); if (!v || !v.duration) return;
    scrubbing = true; bar.classList.add('on'); bar.setPointerCapture(e.pointerId);
    const wasPlaying = !v.paused; v.pause();
    const label = reel.querySelector('.scrub-time'); label.classList.add('show');
    const seek = (ev) => {
      const r = bar.getBoundingClientRect();
      const ratio = clamp((ev.clientX - r.left) / r.width, 0, 1);
      v.currentTime = ratio * v.duration; paintProgress(reel, ratio);
      label.textContent = `${fmtTime(v.currentTime)} / ${fmtTime(v.duration)}`;
    };
    seek(e);
    const move = (ev) => seek(ev);
    const up = () => {
      bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up);
      scrubbing = false; bar.classList.remove('on'); label.classList.remove('show');
      if (wasPlaying) v.play().catch(() => {});
      haptic('light');
    };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });

  // video lifecycle
  feed.addEventListener('loadeddata', (e) => markReady(e.target), true);
  feed.addEventListener('canplay', (e) => markReady(e.target), true);
  feed.addEventListener('ended', (e) => {
    if (e.target !== videoEl(active) || !state.prefs.autoNext) return;
    if (active + 1 < feed.children.length) scrollTo(active + 1);
  }, true);
  feed.addEventListener('error', (e) => { if (e.target.tagName === 'VIDEO' && e.target.getAttribute('src')) retryVideo(e.target); }, true);
}

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

function markReady(v) {
  if (!v || v.tagName !== 'VIDEO' || v.classList.contains('ready')) return;
  v.classList.add('ready');
  v.closest('.reel').classList.add('ready');
  if (v === videoEl(active)) clearTimeout(activeLoadTimer);
  if (!firstReady) { firstReady = true; emit('feed:ready'); }
}

function watchActiveLoad(i) {
  clearTimeout(activeLoadTimer);
  activeLoadTimer = setTimeout(() => {
    const v = videoEl(i);
    if (running && active === i && v && !v.classList.contains('ready')) skipUnavailable(i);
  }, 6500);
}

const retries = new WeakMap();
function retryVideo(v) {
  const n = retries.get(v) || 0;
  if (n >= 2) { if (v === videoEl(active)) skipUnavailable(active); return; }
  retries.set(v, n + 1);
  setTimeout(() => {
    if (!v.getAttribute('src')) return;
    v.load();
    if (v === videoEl(active) && running) {
      watchActiveLoad(active);
      v.play().catch(() => {});
    }
  }, 800 * n);
}

async function skipUnavailable(i) {
  if (!running || active !== i) return;
  clearTimeout(activeLoadTimer);
  if (i + 1 < feed.children.length) { scrollTo(i + 1); return; }
  await loadMore();
  if (active === i && i + 1 < feed.children.length) scrollTo(i + 1);
  else if (active === i && feed.children.length) {
    pauseAll();
    stateMessage('wifi', t('video_unavailable'), t('video_unavailable_sub'), true);
  }
}

function togglePlay() {
  const v = videoEl(active); if (!v) return;
  const flash = reelEl(active).querySelector('.flash');
  if (v.paused) { v.play().catch(() => {}); flash.innerHTML = ic('play'); } else { v.pause(); flash.innerHTML = ic('pause'); }
  flash.classList.add('show'); haptic('light');
  setTimeout(() => flash.classList.remove('show'), 420);
}

function burstHeart(reel, x, y) {
  const h = document.createElement('div');
  h.className = 'heart-burst'; h.style.left = x + 'px'; h.style.top = y + 'px';
  h.innerHTML = ic('heart');
  reel.appendChild(h);
  setTimeout(() => h.remove(), 900);
}

function handleAct(btn, e) {
  e.stopPropagation();
  const reel = btn.closest('.reel'); const id = reel && reel.dataset.id;
  switch (btn.dataset.act) {
    case 'like': toggleLike(id); break;
    case 'share': shareVideo(id); break;
    case 'save': toggleSave(id); break;
    case 'uploader': openUploaderSheet(id); break;
    case 'retry': load(); break;
  }
}

/* ------------------------------------------------------------------ init */
export async function init() {
  feed = $('#feed');
  bindGestures();
  applySoundIcon();
  $('#btnRefresh').addEventListener('click', refresh);
  $('#btnSound').addEventListener('click', toggleSound);
  $('#unmutePill').addEventListener('click', unlockSound);
  document.addEventListener('touchstart', unlockSound, { once: true, passive: true });
  on('video:update', refreshReelUI);
  on('prefs:changed', () => { const v = videoEl(active); if (v) { v.loop = !state.prefs.autoNext; v.muted = !state.prefs.sound || soundBlocked; } applySoundIcon(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAll(); else if (running) playActive(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && running) load({ silent: true });
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && running) load({ silent: true });
  });
  const ok = await load({ first: startParam() || undefined });
  return ok;
}

export function applyLang() {
  if (!feed) return;
  $$('.reel', feed).forEach(el => {
    const id = el.dataset.id;
    const [, share, save] = el.querySelectorAll('.act');
    if (share) share.querySelector('span').textContent = t('share');
    if (save) save.querySelector('span').textContent = state.saved.has(id) ? t('saved') : t('save');
  });
}
