import { state } from './state.js';
import * as api from './api.js';
import { $, esc, avatarImg, timeAgo } from './utils.js';
import { ic } from './icons.js';
import { t } from './i18n.js';
import { openVideo } from './feed.js';
import { haptic } from './tg.js';
import { setBadge } from './badge.js';

let inited = false, lastFetch = 0, onOpen = () => {}, list = [];

export function init(openFeedTab) {
  if (inited) return; inited = true; onOpen = openFeedTab;
  const page = $('#page-notifications');
  page.addEventListener('scroll', () => $('#notifHead').classList.toggle('scrolled', page.scrollTop > 4), { passive: true });
  $('#notifBody').addEventListener('click', async (e) => {
    const row = e.target.closest('[data-vid]');
    if (!row) return;
    haptic('light'); onOpen(); await openVideo(row.dataset.vid);
  });
  $('#notifMarkRead').addEventListener('click', markAllRead);
}

export async function show() {
  const body = $('#notifBody');
  if (!list.length) body.innerHTML = `<div class="list">${'<div class="row"><div class="skel" style="width:44px;height:44px;border-radius:50%"></div><div class="grow"><div class="skel" style="height:14px;width:70%"></div></div></div>'.repeat(5)}</div>`;
  if (Date.now() - lastFetch < 15000 && list.length) { render(); return; }
  try {
    const d = await api.notifications();
    list = d.notifications || []; lastFetch = Date.now();
    render();
    // Opening the tab marks everything as read (badge clears right away).
    if (d.unread > 0) { setBadge(0); api.readNotifications().catch(() => {}); }
  } catch (e) {
    body.innerHTML = `<div class="state">${ic('wifi')}<h3>${t('conn_error')}</h3><p>${t('conn_error_sub')}</p><button class="btn" id="notifRetry">${t('retry')}</button></div>`;
    $('#notifRetry').onclick = () => { lastFetch = 0; list = []; show(); };
  }
}

function markAllRead() { list.forEach(n => { n.read = true; }); setBadge(0); api.readNotifications().catch(() => {}); render(); haptic('success'); }

function render() {
  const body = $('#notifBody');
  if (!list.length) { body.innerHTML = `<div class="state">${ic('bell')}<h3>${t('notif_empty')}</h3><p>${t('notif_empty_sub')}</p></div>`; return; }
  const unread = list.filter(n => !n.read), older = list.filter(n => n.read);
  const rows = (arr) => `<div class="list">${arr.map(n => `
    <button class="row ${n.read ? '' : 'unread'}" data-vid="${esc(n.videoId)}">
      <div class="notif-ava">${avatarImg(n.fromPic, 44, n.fromName)}<span class="kind ${esc(n.type)}">${ic(n.type === 'like' ? 'heart' : n.type === 'save' ? 'bookmark' : 'eye')}</span></div>
      <div class="grow"><div class="title"><b>${esc(n.fromName || '')}</b> ${t('n_' + n.type)}</div><div class="sub">${timeAgo(n.ts)}</div></div>
      ${ic('chev', 'chev')}
    </button>`).join('')}</div>`;
  body.innerHTML = (unread.length ? `<div class="section-title">${t('notif_new')}</div>${rows(unread)}` : '') +
                   (older.length ? `<div class="section-title">${t('notif_earlier')}</div>${rows(older)}` : '') + '<div class="pad-bottom"></div>';
}
export function applyLang() { if (inited && list.length) render(); }
