import { getLastLoginMethod } from './loginMethodPreference';

const STORAGE_KEY = 'learnda_device_known';

/** True once anyone has signed in or registered on this device. */
export const isDeviceKnown = () => {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem(STORAGE_KEY) === '1') return true;
  } catch {
    // no-op
  }
  return getLastLoginMethod() !== null;
};

export const markDeviceKnown = () => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // no-op
  }
};
