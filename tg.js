// Telegram WebApp helpers: init, safe areas, user identity, haptics, back button.
export const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

const safe = (fn) => { try { return fn(); } catch (e) { return undefined; } };

export function initTelegram() {
  if (!tg) return;
  tg.ready();
  tg.expand();
  safe(() => tg.requestFullscreen && tg.requestFullscreen());       // fullscreen (Bot API 8.0+)
  safe(() => tg.disableVerticalSwipes && tg.disableVerticalSwipes()); // swiping the feed must not minimise the app
  safe(() => tg.enableClosingConfirmation && tg.enableClosingConfirmation()); // ask before closing
  applyInsets();
  ['safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged', 'viewportChanged']
    .forEach(ev => safe(() => tg.onEvent(ev, applyInsets)));
}

export function applyInsets() {
  const r = document.documentElement.style;
  const s = (tg && tg.safeAreaInset) || {}, c = (tg && tg.contentSafeAreaInset) || {};
  r.setProperty('--sat', `${(s.top || 0) + (c.top || 0)}px`);
  r.setProperty('--sab', `${s.bottom || 0}px`);
}

export function applyTheme() {
  const scheme = (tg && tg.colorScheme) || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  document.documentElement.dataset.theme = scheme === 'light' ? 'light' : 'dark';
}

export function setChrome(tab) {
  // Header / background colours of Telegram's own chrome (non-fullscreen mode)
  const dark = tab === 'reels' || document.documentElement.dataset.theme === 'dark';
  const color = tab === 'reels' ? '#000000' : (dark ? '#000000' : '#f2f2f7');
  safe(() => tg.setHeaderColor(color));
  safe(() => tg.setBackgroundColor(color));
  safe(() => tg.setBottomBarColor && tg.setBottomBarColor(color));
}

// Resolve who is using the app: initDataUnsafe -> initData in URL hash -> ?uid= (keyboard button)
export function resolveUser() {
  let u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
  if (u && u.id) return u;
  try {
    const raw = new URLSearchParams(location.hash.replace(/^#/, '')).get('tgWebAppData') || (tg && tg.initData);
    if (raw) {
      const parsed = JSON.parse(new URLSearchParams(raw).get('user') || 'null');
      if (parsed && parsed.id) return parsed;
    }
  } catch (e) { /* ignore */ }
  const uid = new URLSearchParams(location.search).get('uid');
  if (uid && /^\d+$/.test(uid)) return { id: Number(uid), fromUrl: true };
  return null;
}

export function initDataRaw() {
  if (tg && tg.initData) return tg.initData;
  try { return new URLSearchParams(location.hash.replace(/^#/, '')).get('tgWebAppData') || ''; } catch (e) { return ''; }
}

export const startParam = () => (tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || new URLSearchParams(location.search).get('start') || '';

export function haptic(kind = 'light') {
  const h = tg && tg.HapticFeedback;
  if (!h) return;
  safe(() => {
    if (kind === 'select') h.selectionChanged();
    else if (kind === 'success' || kind === 'error' || kind === 'warning') h.notificationOccurred(kind);
    else h.impactOccurred(kind);
  });
}

export function openTgLink(url) {
  if (tg && tg.openTelegramLink && /^https:\/\/t\.me\//.test(url)) return tg.openTelegramLink(url);
  window.open(url, '_blank');
}

export function openLink(url) {
  if (tg && tg.openLink) return tg.openLink(url);
  window.open(url, '_blank');
}

export function confirmDialog(message) {
  return new Promise(resolve => {
    if (tg && tg.showConfirm) tg.showConfirm(message, ok => resolve(!!ok));
    else resolve(window.confirm(message));
  });
}

const backHandlers = [];
export function setBack(handler) {
  if (!tg || !tg.BackButton) return;
  safe(() => {
    tg.BackButton.offClick(backHandlers.pop());
    if (handler) { backHandlers.push(handler); tg.BackButton.onClick(handler); tg.BackButton.show(); }
    else tg.BackButton.hide();
  });
}
