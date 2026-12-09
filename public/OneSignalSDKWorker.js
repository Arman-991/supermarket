// Unified root Service Worker for OneSignal Web Push (SDK v16) + Snap Market PWA caching.
// OneSignalSDK.sw.js is loaded first so OneSignal owns closed-app Web Push delivery,
// while /sw.js provides fast shell & capped 120-image offline caching at scope '/'.
try {
  importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
  self.__ONESIGNAL_SW_LOADED__ = true;
} catch {
  self.__ONESIGNAL_SW_LOADED__ = false;
}

importScripts("/sw.js");
