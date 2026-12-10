// The invite code from a friend's link (/invite?ref=CODE), kept on this device
// until the visitor registers, so the friend is credited as a superhero.
const KEY = 'referral_code';

export function readReferralCode() {
  try { return localStorage.getItem(KEY) || undefined; } catch { return undefined; }
}

export function saveReferralCode(code) {
  if (!code) return;
  try { localStorage.setItem(KEY, String(code).slice(0, 40)); } catch { /* storage blocked */ }
}

export function clearReferralCode() {
  try { localStorage.removeItem(KEY); } catch { /* storage blocked */ }
}
