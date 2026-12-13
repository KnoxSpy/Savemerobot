import { $ } from './utils.js';
import { setBack } from './tg.js';

let toastTimer;
export function toast(msg, kind = '') {
  const el = $('#toast');
  el.textContent = msg;
  el.className = kind;
  void el.offsetWidth;            // restart transition
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---- bottom sheets (iOS style, drag the handle to dismiss) ----
const stack = [];
export function openSheet(id) {
  const sheet = document.getElementById(id);
  if (!sheet || sheet.classList.contains('open')) return;
  sheet.classList.add('open');
  stack.push(id);
  syncBack();
}
export function closeSheet(id) {
  const sheet = document.getElementById(id);
  if (!sheet) return;
  sheet.classList.remove('open');
  const i = stack.lastIndexOf(id);
  if (i >= 0) stack.splice(i, 1);
  syncBack();
}
export const topSheet = () => stack[stack.length - 1] || null;

let backFallback = null;
export function setBackFallback(fn) { backFallback = fn; syncBack(); }
function syncBack() {
  if (stack.length) setBack(() => closeSheet(topSheet()));
  else if (backFallback && backFallback.active()) setBack(backFallback.run);
  else setBack(null);
}
export const refreshBack = syncBack;

export function enableSheetDrag(sheetId) {
  const sheet = document.getElementById(sheetId);
  const panel = sheet.querySelector('.panel');
  const grab = sheet.querySelector('.grab');
  sheet.querySelector('.scrim').addEventListener('click', () => closeSheet(sheetId));
  let y0 = 0, dy = 0, drag = false;
  grab.addEventListener('touchstart', e => { drag = true; y0 = e.touches[0].clientY; dy = 0; panel.classList.add('dragging'); }, { passive: true });
  grab.addEventListener('touchmove', e => { if (!drag) return; dy = Math.max(0, e.touches[0].clientY - y0); panel.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const end = () => {
    if (!drag) return; drag = false;
    panel.classList.remove('dragging'); panel.style.transform = '';
    if (dy > 90) closeSheet(sheetId);
  };
  grab.addEventListener('touchend', end);
  grab.addEventListener('touchcancel', end);
}
