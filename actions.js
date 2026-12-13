// Shared video actions (feed rail and uploader sheet both use these).
import { state, persistSets, emit } from './state.js';
import * as api from './api.js';
import { t } from './i18n.js';
import { toast } from './ui.js';
import { haptic, confirmDialog, openTgLink } from './tg.js';
import { shareUrl } from './utils.js';

export async function toggleLike(id, forceOn = false) {
  id = String(id);
  const v = state.videoMap.get(id);
  const wasLiked = state.liked.has(id);
  if (forceOn && wasLiked) return;
  const next = !wasLiked;
  // optimistic update
  next ? state.liked.add(id) : state.liked.delete(id);
  if (v) v.likes = Math.max(0, (v.likes || 0) + (next ? 1 : -1));
  persistSets();
  emit('video:update', id);
  haptic(next ? 'medium' : 'light');
  try { await api.like(id, next); }
  catch (e) {
    next ? state.liked.delete(id) : state.liked.add(id);          // roll back
    if (v) v.likes = Math.max(0, (v.likes || 0) + (next ? -1 : 1));
    persistSets(); emit('video:update', id); toast(t('fail'), 'error');
  }
}

export async function toggleSave(id) {
  id = String(id);
  const next = !state.saved.has(id);
  next ? state.saved.add(id) : state.saved.delete(id);
  persistSets();
  emit('video:update', id);
  haptic('light');
  try {
    await api.save(id, next);
    toast(next ? t('saved_toast') : t('unsaved_toast'));
    emit('saved:changed');
  } catch (e) {
    next ? state.saved.delete(id) : state.saved.add(id);
    persistSets(); emit('video:update', id); toast(t('fail'), 'error');
  }
}

export async function reportVideo(id) {
  if (!(await confirmDialog(t('report_q')))) return;
  try { await api.report(String(id)); haptic('success'); toast(t('reported')); }
  catch (e) { toast(t('fail'), 'error'); }
}

export function shareVideo(id) {
  const url = shareUrl(id);
  haptic('light');
  try { navigator.clipboard && navigator.clipboard.writeText(url).then(() => toast(t('link_copied'))).catch(() => {}); } catch (e) { /* clipboard blocked */ }
  openTgLink(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent('Check out this Reel!')}`);
}
