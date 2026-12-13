// Uploader details sheet (Open chat / Save / Report + video info).
import { state, on } from './state.js';
import { $, esc, avatarImg, vbadge, isVerified, isOfficialAccount, isHandle, displayName, fmtNum } from './utils.js';
import { ic } from './icons.js';
import { t } from './i18n.js';
import { openSheet, closeSheet, enableSheetDrag } from './ui.js';
import { toggleSave, reportVideo, shareVideo } from './actions.js';
import { openTgLink } from './tg.js';

let currentId = null;

export function initSheets() { enableSheetDrag('uploaderSheet'); on('video:update', id => { if (id === currentId) render(); }); }

export function openUploaderSheet(videoId) {
  currentId = String(videoId);
  render();
  openSheet('uploaderSheet');
}

function render() {
  const v = state.videoMap.get(currentId);
  if (!v) return;
  const name = displayName(v);
  const verified = isVerified(name, v.uploaderId);
  const canChat = isHandle(name) && !isOfficialAccount(name, v.uploaderId);
  const saved = state.saved.has(currentId);

  $('#uploaderBody').innerHTML = `
    <div class="up-head">
      ${avatarImg(v.uploaderPic, 84, name)}
      <h3>${esc(name)} ${vbadge(verified)}</h3>
    </div>
    <div class="up-actions">
      ${canChat ? `<button class="act-tile blue" data-do="chat">${ic('chat')}<span>${t('open_chat')}</span></button>` : `<button class="act-tile blue" data-do="share">${ic('share')}<span>${t('share')}</span></button>`}
      <button class="act-tile green ${saved ? 'on' : ''}" data-do="save">${ic('bookmark', saved ? 'fill' : '')}<span>${saved ? t('saved') : t('save')}</span></button>
      <button class="act-tile red" data-do="report">${ic('flag')}<span>${t('report')}</span></button>
    </div>
    <div class="kv">
      <div><span>${t('size')}</span><span>${esc(v.formattedSize || t('unknown'))}</span></div>
      <div><span>${t('date')}</span><span>${esc(v.formattedDate || t('unknown'))}</span></div>
      <div><span>${t('stat_views')}</span><span>${fmtNum(v.views)}</span></div>
      <div><span>${t('likes')}</span><span>${fmtNum(v.likes)}</span></div>
    </div>`;

  $('#uploaderBody').onclick = (e) => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    const act = b.dataset.do;
    if (act === 'chat') openTgLink(`https://t.me/${name.replace('@', '')}`);
    else if (act === 'share') shareVideo(currentId);
    else if (act === 'save') toggleSave(currentId);
    else if (act === 'report') { closeSheet('uploaderSheet'); reportVideo(currentId); }
  };
}
