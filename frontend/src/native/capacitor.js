// Native shell setup for the Capacitor app (Android now, iOS later).
// Loaded only inside the app, so the website never downloads these plugins.
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export const isNativeApp = () => Boolean(window.Capacitor?.isNativePlatform?.());

export async function initNativeShell() {
  document.documentElement.classList.add('is-native-app');

  // Android back button: go back inside the app; on the first screen, leave it.
  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else App.exitApp();
  });
  App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) window.dispatchEvent(new Event('learnda:app-resumed'));
  });

  try {
    const dark = document.documentElement.dataset.theme === 'dark'
      || window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light });
  } catch { /* Status bar styling is cosmetic. */ }

  // The splash stays up until React has painted the first screen.
  requestAnimationFrame(() => {
    SplashScreen.hide().catch(() => undefined);
  });
}
