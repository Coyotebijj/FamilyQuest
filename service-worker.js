// Incrémente cette version à chaque mise à jour de l'application
const CACHE = "familiquest-v29";
const FICHIERS = [
  "./",
  "./index.html",
  "./css/accueil.css",
  "./css/base.css",
  "./css/mise-en-page.css",
  "./css/parametres.css",
  "./css/responsive.css",
  "./css/mobile.css",
  "./css/roles.css",
  "./css/cartes-nav.css",
  "./css/comptes.css",
  "./css/famille.css",
  "./js/core.js",
  "./js/config.js",
  "./js/roles.js", "./js/themes.js", "./css/themes.css",
  "./js/stats.js",
  "./js/gamification.js",
  "./js/notifications.js",
  "./js/pwa.js",
  "./js/demandes.js",
  "./js/sync.js",
  "./js/comptes.js",
  "./js/qrcode-lib.js",
  "./js/famille.js",
  "./js/securite.js",
  "./js/connexion.js",
  "./js/cartes-accueil.js",
  "./js/navigation.js",
  "./js/donnees.js",
  "./js/taches.js",
  "./js/recompenses.js",
  "./js/calendrier.js",
  "./js/parametres.js",
  "./js/rendu.js",
  "./js/main.js",
  "./js/demarrage.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => Promise.all(FICHIERS.map((f) => fetch(f, { cache: "reload" }).then((r) => c.put(f, r))))));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k.startsWith("familiquest-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // Réseau d'abord (toujours la dernière version), cache en secours hors ligne
  event.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((rep) => {
        const copie = rep.clone();
        caches.open(CACHE).then((c) => c.put(req, copie));
        return rep;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match("./index.html")))
  );
});

// Phase 8 : un appui sur une notification ramène vers l'application (ou l'ouvre si elle était fermée)
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "./index.html";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((liste) => {
      for (const c of liste) {
        if ("focus" in c) return c.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
