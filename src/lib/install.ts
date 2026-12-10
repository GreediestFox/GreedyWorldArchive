/**
 * Installing the site as an app (manifest in src/app/manifest.ts, service
 * worker in public/sw.js). This script runs in <head> before React loads:
 * it registers the service worker and keeps Chrome/Edge's install offer
 * (beforeinstallprompt, which can fire before the page has hydrated) on
 * window.__gwaInstall for the Install app button (components/install-app.tsx).
 */
export const INSTALL_EVENT = "gwa-install";

export const installScript = `(function(){
try{
  window.addEventListener("beforeinstallprompt",function(e){
    e.preventDefault();window.__gwaInstall=e;window.dispatchEvent(new Event("${INSTALL_EVENT}"));
  });
  window.addEventListener("appinstalled",function(){
    window.__gwaInstall=null;window.dispatchEvent(new Event("${INSTALL_EVENT}"));
  });
  if("serviceWorker" in navigator){
    window.addEventListener("load",function(){
      navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}).catch(function(){});
    });
  }
}catch(e){}
})();`;

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

declare global {
  interface Window {
    __gwaInstall?: InstallPromptEvent | null;
  }
}

/** True when the site is already running as the installed app. */
export function runningAsApp() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone / iPad Safari: no install offer, the person adds it from the Share menu. */
export function isIos() {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
