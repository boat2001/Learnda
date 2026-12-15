// The accounts this device remembers. Each entry holds the device token the
// server issued for (account, device) plus what the "Who's learning?" screen
// shows: photo, name, class, and whether a PIN is needed.
//
// The token is a credential: anyone holding it can open accounts below
// Class 4. It lives only in this browser's storage and is revoked on the
// server when the account is removed from the device.

const KEY = 'learnda.device.v1';
const MAX_ACCOUNTS = 12;

const read = () => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
};

const write = (value) => {
  localStorage.setItem(KEY, JSON.stringify(value));
  window.dispatchEvent(new Event('learnda:device-accounts'));
};

const randomId = () => (window.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

/** A stable id for this browser, sent so the server can tell devices apart. */
export function getDeviceId() {
  const state = read();
  if (state.deviceId) return state.deviceId;
  const deviceId = randomId();
  write({ ...state, deviceId });
  return deviceId;
}

/** A human label for the device list a parent may see later, e.g. "Android phone". */
export function deviceLabel() {
  const ua = navigator.userAgent || '';
  const kind = /iPad|Tablet/i.test(ua) ? 'tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'phone' : 'computer';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|Mac OS/i.test(ua) ? 'Apple' : /Windows/i.test(ua) ? 'Windows' : /Linux|CrOS/i.test(ua) ? 'Linux' : '';
  return [os, kind].filter(Boolean).join(' ');
}

export const listDeviceAccounts = () => (Array.isArray(read().accounts) ? read().accounts : []);

export const hasDeviceAccounts = () => listDeviceAccounts().length > 0;

/** Remembers (or refreshes) an account from a server `device_account` card. */
export function rememberAccount(card) {
  if (!card?.token || !card?.user_id) return;
  const state = read();
  const others = (state.accounts || []).filter((a) => a.user_id !== card.user_id);
  const entry = {
    token: card.token,
    user_id: card.user_id,
    kind: card.kind || 'learner',
    name: card.name,
    avatar_url: card.avatar_url || null,
    class_level: card.class_level || null,
    pin_required: Boolean(card.pin_required),
    needs_pin_setup: Boolean(card.needs_pin_setup),
    learner_id: card.learner_id || null,
    phone_hint: card.phone_hint || null,
    last_used_at: new Date().toISOString(),
  };
  write({ ...state, accounts: [entry, ...others].slice(0, MAX_ACCOUNTS) });
}

export function forgetAccount(userId) {
  const state = read();
  write({ ...state, accounts: (state.accounts || []).filter((a) => a.user_id !== userId) });
}

/**
 * Brings the cards up to date (new photo, promoted class, PIN now needed) and
 * drops accounts the server no longer recognises on this device.
 */
export function applyFreshCards(cards) {
  const state = read();
  const accounts = state.accounts || [];
  const next = accounts
    .map((account, i) => (cards[i] ? { ...account, ...cards[i], token: account.token } : null))
    .filter(Boolean);
  write({ ...state, accounts: next });
  return next;
}
