// One door to device features, so Learnda behaves the same everywhere:
// the Android/iOS app (Capacitor), the installed desktop/phone app (PWA), and
// the browser. Screens call these helpers and never check the platform
// themselves. Inside the native app the Capacitor plugins are used; elsewhere
// the same plugins fall back to web APIs (vibrate, Web Share, clipboard,
// navigator.onLine), and when even those are missing the helper degrades
// quietly (no buzz, copy instead of share).
//
// Plugins load on first use, so pages that never share or buzz never
// download them.

const isNative = () => Boolean(window.Capacitor?.isNativePlatform?.());

/** 'android' | 'ios' | 'web' */
export function platformKind() {
  const name = window.Capacitor?.getPlatform?.();
  return name === 'android' || name === 'ios' ? name : 'web';
}

/** True for the store app and for the installed (home screen / desktop) web app. */
export function isInstalledApp() {
  if (isNative()) return true;
  return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone);
}

const reducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// ------------------------------------------------------------------ haptics

const VIBRATE_MS = { tap: 8, success: [12, 60, 18], warning: [20, 40, 20], error: [30, 50, 30] };

/**
 * A small buzz: 'tap' (a key press), 'success', 'warning' or 'error'.
 * Skipped for people who ask for reduced motion.
 */
export async function haptic(kind = 'tap') {
  if (reducedMotion()) return;
  try {
    if (isNative()) {
      const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
      if (kind === 'tap') await Haptics.impact({ style: ImpactStyle.Light });
      else {
        const type = { success: NotificationType.Success, warning: NotificationType.Warning, error: NotificationType.Error }[kind];
        await Haptics.notification({ type: type || NotificationType.Success });
      }
      return;
    }
    navigator.vibrate?.(VIBRATE_MS[kind] || VIBRATE_MS.tap);
  } catch {
    // A missing motor is not an error.
  }
}

// ---------------------------------------------------------------- clipboard

/** Copies text. Resolves true if it worked. */
export async function copyText(text) {
  try {
    if (isNative()) {
      const { Clipboard } = await import('@capacitor/clipboard');
      await Clipboard.write({ string: String(text) });
      return true;
    }
    await navigator.clipboard.writeText(String(text));
    return true;
  } catch {
    return false;
  }
}

// -------------------------------------------------------------------- share

/**
 * Opens the system share sheet (WhatsApp, SMS, email…). Where there is none
 * (most desktop browsers) the link is copied instead.
 * Resolves 'shared' | 'copied' | 'cancelled' | 'failed'.
 */
export async function shareOrCopy({ title, text, url }) {
  try {
    if (isNative()) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title, text, url, dialogTitle: title });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return 'shared';
    }
  } catch (error) {
    // Closing the sheet is a choice, not a failure.
    if (error?.name === 'AbortError' || /cancel/i.test(String(error?.message))) return 'cancelled';
  }
  return (await copyText([text, url].filter(Boolean).join(' '))) ? 'copied' : 'failed';
}

// ------------------------------------------------------------------ network

/** Current connection, as best the device knows. */
export async function isOnline() {
  try {
    if (isNative()) {
      const { Network } = await import('@capacitor/network');
      return (await Network.getStatus()).connected;
    }
  } catch {
    // fall through to the browser's view
  }
  return navigator.onLine !== false;
}

/** Calls onChange(online) whenever the connection drops or returns. Returns an unsubscribe. */
export function watchNetwork(onChange) {
  let stopped = false;
  let removeNative = null;
  const online = () => onChange(true);
  const offline = () => onChange(false);

  if (isNative()) {
    import('@capacitor/network')
      .then(({ Network }) => Network.addListener('networkStatusChange', (status) => onChange(status.connected)))
      .then((handle) => { if (stopped) handle.remove(); else removeNative = () => handle.remove(); })
      .catch(() => undefined);
  } else {
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
  }
  return () => {
    stopped = true;
    removeNative?.();
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
  };
}
