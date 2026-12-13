import { state } from './state.js';
import { $ } from './utils.js';
export function setBadge(n) {
  state.unread = n;
  const b = $('#notifBadge');
  b.textContent = n > 99 ? '99+' : String(n);
  b.classList.toggle('show', n > 0);
}
