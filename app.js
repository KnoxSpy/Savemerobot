// App entry: boot Telegram, tabs, lazy page modules.
import { state, on } from './state.js';
import { tg, initTelegram, applyTheme, setChrome, resolveUser, haptic } from './tg.js';
import { t, setLang, applyI18n, initialLang } from './i18n.js';
import { $, $$ } from './utils.js';
import { setBackFallback, refreshBack } from './ui.js';
import { setBadge } from './badge.js';
import * as api from './api.js';
import * as feed from './feed.js';
import { initSheets } from './sheets.js';

const mods = {};                 // lazily loaded page modules
const loaders = {
  search: () => import('./search.js'),
  notifications: () => import('./notifications.js'),
  profile: () => import('./profile.js')
};

async function getMod(name) { return mods[name] || (mods[name] = await loaders[name]()); }

/* ---------------------------------------------------------------- tabs */
async function switchTab(tab) {
  if (tab === state.tab) {                       // tapping the active tab: scroll to top / refresh
    if (tab === 'reels') feed.refresh();
    else { const p = $(`#page-${tab}`); p.scrollTo({ top: 0, behavior: 'smooth' }); }
    haptic('light');
    return;
  }
  haptic('select');
  state.tab = tab;
  document.body.dataset.tab = tab;
  $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $$('.page').forEach(p => p.classList.toggle('active', p.id === `page-${tab}`));
  feed.setRunning(tab === 'reels');
  setChrome(tab);
  refreshBack();

  if (tab !== 'reels') {
    const m = await getMod(tab);
    const goFeed = () => switchTab('reels');
    if (tab === 'search') m.init(goFeed);
    if (tab === 'notifications') { m.init(goFeed); m.show(); }
    if (tab === 'profile') { m.init(goFeed, applyAll); m.show(); }
  }
}

function applyAll() {
  applyI18n();
  feed.applyLang();
  Object.values(mods).forEach(m => m.applyLang && m.applyLang());
}

function requestClose() {
  haptic('warning');
  const dialog = $('#exitDialog');
  dialog.hidden = false;
  $('#exitContinue').focus();
}

/* ---------------------------------------------------------------- boot */
function hideSplash() { $('#splash').classList.add('hide'); }

async function boot() {
  initTelegram();
  applyTheme();
  if (tg && tg.onEvent) tg.onEvent('themeChanged', () => { applyTheme(); setChrome(state.tab); });
  setChrome('reels');

  const u = resolveUser();
  state.user = {
    id: u ? u.id : (tg ? null : 'demo_user_123'),
    name: u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : '',
    username: u && u.username ? `@${u.username}` : (u && u.first_name) || 'Guest_User',
    photo: (u && u.photo_url) || ''
  };
  setLang(initialLang(u && u.language_code));
  applyI18n();
  initSheets();

  $$('.tab').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  setBackFallback({ active: () => true, run: () => state.tab === 'reels' ? requestClose() : switchTab('reels') });
  $('#exitContinue').addEventListener('click', () => { $('#exitDialog').hidden = true; haptic('light'); });
  $('#exitClose').addEventListener('click', () => {
    $('#exitDialog').hidden = true;
    if (tg && tg.close) tg.close();
    else window.close();
  });
  $('#exitDialog').addEventListener('click', e => {
    if (e.target === $('#exitDialog')) $('#exitContinue').click();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#exitDialog').hidden) $('#exitContinue').click();
  });

  // Start loading videos immediately; user data loads in parallel.
  const splashTimer = setTimeout(hideSplash, 3500);
  on('feed:ready', () => { clearTimeout(splashTimer); hideSplash(); feed.setRunning(state.tab === 'reels'); });
  const feedReady = feed.init().then(ok => { if (!ok) { clearTimeout(splashTimer); hideSplash(); } feed.setRunning(state.tab === 'reels'); });

  syncMe();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncMe(); });

  // Warm the other tabs while the browser is idle (they stay out of the first paint).
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
  idle(() => Object.keys(loaders).forEach(getMod));
  await feedReady;
}

let lastMe = 0;
async function syncMe() {
  if (!state.user.id || Date.now() - lastMe < 30000) return;
  lastMe = Date.now();
  try {
    const me = await api.me();
    state.me = me;
    Object.assign(state.settings, me.settings || {});
    setBadge(me.unread || 0);
    if (me.lang && me.lang !== state.lang) { setLang(me.lang); applyAll(); }
  } catch (e) { /* non-critical */ }
}

boot();
