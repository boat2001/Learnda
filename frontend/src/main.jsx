import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import './styles/loading.css';
import './styles/mobileApp.css';
import { initLearndaPwa } from "./utils/pwaInstall";
import { leaveSplashWhenReady } from "./utils/appSplash";

initLearndaPwa();

// Capacitor injects window.Capacitor before the page loads.
const isNativeApp = Boolean(window.Capacitor?.isNativePlatform?.());

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter
    future={{
      v7_relativeSplatPath: true,
      v7_startTransition: true,
    }}
  >
    <App />
  </BrowserRouter>
);

leaveSplashWhenReady();

if (isNativeApp) {
  import("./native/capacitor").then((native) => native.initNativeShell()).catch(() => undefined);
}

// The app ships its files inside the install, so it needs no service worker.
if ("serviceWorker" in navigator && !isNativeApp) {
  if (import.meta.env.DEV) {
    // Local development must always use Vite's current source, including HMR.
    navigator.serviceWorker.getRegistrations().then((registrations) => Promise.all(
      registrations.filter((registration) => {
        const worker = registration.active || registration.waiting || registration.installing;
        return worker && new URL(worker.scriptURL).pathname === '/sw.js';
      }).map((registration) => registration.unregister()),
    )).catch(() => undefined);
    if ('caches' in window) {
      caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('learnda-pwa-')).map((key) => caches.delete(key)))).catch(() => undefined);
    }
  } else {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    });
  }
}
