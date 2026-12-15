// The opening screen (markup and styles in index.html): the flapping Bee.
// It behaves the same in the store app, the installed app and the browser:
// it stays for a few wing beats, waits until we know who is signed in and the
// first real page has drawn (not its loading skeleton), then the bee flies
// off. Skeletons are only for pages loading after that.
import { useAuthStore } from '../store/authStore';

const MIN_MS = 700; // a few wing beats, even on a fast connection
const MAX_MS = 5000; // on a very slow connection the page's skeleton takes over
const LEAVE_MS = 420;

/** The first page is on screen: something is drawn and no skeleton is showing. */
const pageReady = (page) => Boolean(page?.firstElementChild) && !page.querySelector('[data-skeleton]');

const authReady = () => {
  const { hasChecked, loading } = useAuthStore.getState();
  return hasChecked && !loading;
};

export function leaveSplashWhenReady() {
  const root = document.documentElement;
  if (!root.classList.contains('has-splash')) return;

  const page = document.getElementById('root');
  let left = false;
  const stops = [];
  const leave = () => {
    if (left) return;
    left = true;
    stops.forEach((stop) => stop());
    root.classList.add('splash-leaving');
    setTimeout(() => {
      root.classList.remove('has-splash', 'splash-leaving', 'splash-web');
      document.getElementById('app-splash')?.remove();
    }, LEAVE_MS);
  };
  const check = () => { if (authReady() && pageReady(page)) leave(); };

  setTimeout(() => {
    check();
    if (left) return;
    const drawn = new MutationObserver(check);
    drawn.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-skeleton'] });
    stops.push(() => drawn.disconnect(), useAuthStore.subscribe(check));
  }, Math.max(0, MIN_MS - performance.now()));
  setTimeout(leave, MAX_MS);
}
