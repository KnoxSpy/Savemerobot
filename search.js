import { state, store, remember } from './state.js';
import * as api from './api.js';
import { $, esc, debounce, avatarImg } from './utils.js';
import { ic } from './icons.js';
import { t } from './i18n.js';
import { tilesHtml, observeTiles } from './grid.js';
import { openVideo } from './feed.js';
import { haptic } from './tg.js';

let inited = false, lastQ = null, reqId = 0;
let onOpen = () => {};

const recents = () => store.get('recent_searches', []);
function addRecent(q) { q = q.trim(); if (!q) return; store.set('recent_searches', [q, ...recents().filter(x => x !== q)].slice(0, 8)); }

export function init(openFeedTab) {
  if (inited) return; inited = true; onOpen = openFeedTab;
  const page = $('#page-search'), input = $('#searchInput'), bar = $('#searchbar'), field = $('#searchField');

  const sync = () => field.classList.toggle('has-text', !!input.value);
  const run = debounce(() => query(input.value), 260);
  input.addEventListener('input', () => { sync(); run(); });
  input.addEventListener('focus', () => bar.classList.add('focus'));
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { input.blur(); addRecent(input.value); } });
  $('#searchClear').addEventListener('click', () => { input.value = ''; sync(); input.focus(); query(''); });
  $('#searchCancel').addEventListener('click', () => { input.value = ''; sync(); input.blur(); bar.classList.remove('focus'); query(''); });
  page.addEventListener('scroll', () => $('#searchHead').classList.toggle('scrolled', page.scrollTop > 4), { passive: true });

  $('#searchBody').addEventListener('click', async (e) => {
    const open = e.target.closest('[data-open]');
    if (open) { haptic('light'); onOpen(); await openVideo(open.dataset.open); return; }
    const person = e.target.closest('[data-q]');
    if (person) { input.value = person.dataset.q; sync(); addRecent(person.dataset.q); query(person.dataset.q); haptic('select'); }
    if (e.target.closest('[data-clear-recent]')) { store.set('recent_searches', []); render(lastData, ''); }
  });
  query('');
}

let lastData = null;
async function query(q) {
  q = q.trim();
  if (q === lastQ && lastData) return;
  lastQ = q;
  const id = ++reqId;
  const body = $('#searchBody');
  if (!lastData) body.innerHTML = skeleton();
  try {
    const d = await api.search(q);
    if (id !== reqId) return;       // a newer search already started
    lastData = d; remember(d.videos);
    render(d, q);
  } catch (e) {
    if (id === reqId) body.innerHTML = `<div class="state">${ic('wifi')}<h3>${t('conn_error')}</h3><p>${t('conn_error_sub')}</p><button class="btn" id="searchRetry">${t('retry')}</button></div>`;
    const r = $('#searchRetry'); if (r) r.onclick = () => { lastQ = null; lastData = null; query($('#searchInput').value); };
  }
}

function render(d, q) {
  const body = $('#searchBody');
  if (!d) return;
  let html = '';
  if (!q && recents().length) {
    html += `<div class="section-title" style="display:flex;justify-content:space-between">${t('recent')}<button data-clear-recent style="color:var(--tg-blue);text-transform:none;font-weight:600">${t('clear')}</button></div>
      <div class="chips">${recents().map(r => `<button class="chip" data-q="${esc(r)}">${ic('clock')}${esc(r)}</button>`).join('')}</div>`;
  }
  if (d.people && d.people.length) {
    html += `<div class="section-title">${t('people')}</div><div class="people">${d.people.map(p => `
      <button class="person" data-q="${esc(String(p.name || '').replace('@', ''))}">${avatarImg(p.pic, 62, p.name)}<span>${esc(p.name)}</span></button>`).join('')}</div>`;
  }
  if (d.videos && d.videos.length) {
    html += `<div class="section-title">${q ? t('videos') : t('trending')}</div><div class="grid two">${tilesHtml(d.videos)}</div>`;
  } else if (q) {
    html += `<div class="state">${ic('search')}<h3>${t('no_results')}</h3><p>${t('no_results_sub')}</p></div>`;
  } else if (!html) {
    html += `<div class="state">${ic('film')}<h3>${t('no_videos')}</h3><p>${t('no_videos_sub')}</p></div>`;
  }
  body.innerHTML = html + '<div class="pad-bottom"></div>';
  observeTiles(body);
}

const skeleton = () => `<div class="section-title">&nbsp;</div><div class="grid two">${'<div class="tile skel" style="opacity:1"></div>'.repeat(6)}</div>`;
export function applyLang() { if (inited) { lastQ = null; render(lastData, $('#searchInput').value.trim()); } }
