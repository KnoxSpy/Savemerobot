import { state, savePrefs, emit, remember } from './state.js';
import * as api from './api.js';
import { $, esc, fmtNum, avatarImg, vbadge, isVerified } from './utils.js';
import { ic } from './icons.js';
import { t, setLang, applyI18n } from './i18n.js';
import { tilesHtml, observeTiles } from './grid.js';
import { openVideo } from './feed.js';
import { toast } from './ui.js';
import { haptic, openTgLink } from './tg.js';
import { setBadge } from './badge.js';

let inited = false, onOpen = () => {}, onLang = () => {};
let section = 'mine', lastMe = 0;

export function init(openFeedTab, langChanged) {
  if (inited) return; inited = true; onOpen = openFeedTab; onLang = langChanged;
  const page = $('#page-profile');
  page.addEventListener('scroll', () => $('#profileHead').classList.toggle('scrolled', page.scrollTop > 120), { passive: true });
  $('#profileBody').addEventListener('click', onClick);
  $('#profileBody').addEventListener('change', onChange);
}

export async function show() {
  render();
  if (Date.now() - lastMe < 20000 && state.me) return;
  try {
    state.me = await api.me(); lastMe = Date.now();
    Object.assign(state.settings, state.me.settings || {});
    setBadge(state.me.unread || 0);
    render();
  } catch (e) { /* keep what we have */ }
}

function name() { return (state.me && state.me.name) || state.user.name || state.user.username || t('guest'); }

function render() {
  const me = state.me || {}, st = me.stats || {};
  const photo = me.photo || state.user.photo;
  const n = name();
  $('#profileBody').innerHTML = `
    <div class="hero">
      ${avatarImg(photo, 92, n)}
      <h2>${esc(n)} ${vbadge(isVerified(n, String(state.user.id)))}</h2>
      <div class="id">ID ${esc(state.user.id || '-')}</div>
    </div>
    <div class="stats">
      <div class="stat"><b>${fmtNum(st.videos)}</b><span>${t('stat_videos')}</span></div>
      <div class="stat"><b>${fmtNum(st.likes)}</b><span>${t('stat_likes')}</span></div>
      <div class="stat"><b>${fmtNum(st.views)}</b><span>${t('stat_views')}</span></div>
    </div>
    <div class="seg" role="tablist">
      <button data-sec="mine" class="${section === 'mine' ? 'on' : ''}">${t('my_videos')}</button>
      <button data-sec="saved" class="${section === 'saved' ? 'on' : ''}">${t('saved_videos')}</button>
      <button data-sec="settings" class="${section === 'settings' ? 'on' : ''}">${t('settings')}</button>
    </div>
    <div id="secBody"></div>
    <div class="pad-bottom"></div>`;
  renderSection();
}

async function renderSection() {
  const box = $('#secBody');
  if (section === 'settings') { box.innerHTML = settingsHtml(); return; }
  box.innerHTML = `<div class="grid">${'<div class="tile skel" style="opacity:1;border-radius:0"></div>'.repeat(6)}</div>`;
  const want = section;
  try {
    const d = await api.userVideos(want);
    if (want !== section) return;
    remember(d.videos);
    if (!d.videos.length) {
      box.innerHTML = want === 'mine'
        ? `<div class="state">${ic('film')}<h3>${t('no_my_videos')}</h3><p>${t('no_my_videos_sub')}</p></div>`
        : `<div class="state">${ic('bookmark')}<h3>${t('no_saved')}</h3><p>${t('no_saved_sub')}</p></div>`;
      return;
    }
    box.innerHTML = `<div class="grid">${tilesHtml(d.videos, { showName: false })}</div>`;
    observeTiles(box);
  } catch (e) {
    box.innerHTML = `<div class="state">${ic('wifi')}<h3>${t('conn_error')}</h3><p>${t('conn_error_sub')}</p><button class="btn" data-retry>${t('retry')}</button></div>`;
  }
}

function toggleRow(id, icon, color, title, sub, checked) {
  return `<label class="row compact" for="${id}"><span class="ricon ${color}">${ic(icon)}</span>
    <div class="grow"><div class="title">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>
    <span class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><i></i></span></label>`;
}

function settingsHtml() {
  const s = state.settings;
  return `
    <div class="list">
      ${toggleRow('setUpload', 'upload', 'c-blue', t('upload_reels'), t('upload_reels_sub'), s.uploadingReels !== false)}
      ${toggleRow('setNotify', 'bell', 'c-red', t('notifications'), t('notifications_sub'), s.notifications !== false)}
    </div>
    <div class="section-title">${t('settings')}</div>
    <div class="list">
      ${toggleRow('setSound', 'volume', 'c-green', t('sound'), '', state.prefs.sound)}
      ${toggleRow('setAuto', 'bolt', 'c-orange', t('autoscroll'), t('autoscroll_sub'), state.prefs.autoNext)}
      <div class="row compact"><span class="ricon c-purple">${ic('globe')}</span>
        <div class="grow"><div class="title">${t('language')}</div></div>
        <div class="lang"><button data-lang="en" class="${state.lang === 'en' ? 'on' : ''}">English</button><button data-lang="bn" class="${state.lang === 'bn' ? 'on' : ''}">বাংলা</button></div>
      </div>
    </div>
    <div class="section-title">${t('about')}</div>
    <div class="list">
      <button class="row compact" data-bot><span class="ricon c-blue">${ic('chat')}</span><div class="grow"><div class="title">${t('open_bot')}</div></div>${ic('chev', 'chev')}</button>
    </div>
    <div class="foot">SnapSavingBot · Reels</div>`;
}

async function onClick(e) {
  const sec = e.target.closest('[data-sec]');
  if (sec) { section = sec.dataset.sec; haptic('select'); $('#profileBody').querySelectorAll('[data-sec]').forEach(b => b.classList.toggle('on', b === sec)); renderSection(); return; }
  const open = e.target.closest('[data-open]');
  if (open) { haptic('light'); onOpen(); await openVideo(open.dataset.open); return; }
  if (e.target.closest('[data-retry]')) { renderSection(); return; }
  if (e.target.closest('[data-bot]')) { openTgLink('https://t.me/SnapSavingBot'); return; }
  const lang = e.target.closest('[data-lang]');
  if (lang && lang.dataset.lang !== state.lang) {
    setLang(lang.dataset.lang); haptic('select');
    api.setLang(state.lang).catch(() => {});
    onLang();                // re-translate the whole app
    render();
  }
}

async function onChange(e) {
  const id = e.target.id;
  haptic('select');
  if (id === 'setSound') { state.prefs.sound = e.target.checked; savePrefs(); emit('prefs:changed'); return; }
  if (id === 'setAuto') { state.prefs.autoNext = e.target.checked; savePrefs(); emit('prefs:changed'); return; }
  if (id === 'setUpload' || id === 'setNotify') {
    const next = { uploadingReels: $('#setUpload').checked, notifications: $('#setNotify').checked };
    Object.assign(state.settings, next);
    try { await api.saveSettings(next); toast(t('settings_saved')); }
    catch (err) { toast(t('fail'), 'error'); e.target.checked = !e.target.checked; Object.assign(state.settings, { uploadingReels: $('#setUpload').checked, notifications: $('#setNotify').checked }); }
  }
}
export function applyLang() { if (inited) render(); }
