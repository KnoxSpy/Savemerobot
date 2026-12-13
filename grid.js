// Video tiles (3-col grid / 2-col cards) with lazily loaded first-frame previews.
import { remember } from './state.js';
import { esc, fmtNum, displayName } from './utils.js';
import { ic } from './icons.js';

const MAX_PREVIEWS = 4;
let active = 0;
const queue = [];

const io = new IntersectionObserver((entries) => {
  entries.forEach(en => {
    const tile = en.target;
    if (en.isIntersecting) enqueue(tile);
    else release(tile);
  });
}, { rootMargin: '120px' });

function enqueue(tile) {
  if (tile._v || tile._queued) return;
  tile._queued = true; queue.push(tile); pump();
}
function pump() {
  while (active < MAX_PREVIEWS && queue.length) {
    const tile = queue.shift(); tile._queued = false;
    if (!tile.isConnected) continue;
    active++;
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'metadata';
    v.src = `/api/video/stream/${encodeURIComponent(tile.dataset.file)}#t=0.1`;
    const done = () => { active = Math.max(0, active - 1); pump(); };
    v.addEventListener('loadeddata', () => { v.classList.add('ready'); done(); }, { once: true });
    v.addEventListener('error', done, { once: true });
    tile.prepend(v); tile._v = v;
  }
}
function release(tile) {
  tile._queued = false;
  if (!tile._v || tile._v.classList.contains('ready')) return; // keep decoded previews
}

export function tilesHtml(list, { showName = true } = {}) {
  remember(list);
  return list.map((v, i) => `
    <button class="tile" data-open="${esc(v.id)}" data-file="${esc(v.fileId)}" style="animation-delay:${Math.min(i, 12) * 25}ms" aria-label="${esc(displayName(v))}">
      <div class="ph">${ic('play')}</div>
      <div class="tmeta">${ic('eye')}<span>${fmtNum(v.views)}</span>${showName ? `<span class="nm">${esc(displayName(v))}</span>` : ''}</div>
    </button>`).join('');
}

export function observeTiles(root) { root.querySelectorAll('.tile').forEach(t => io.observe(t)); }
