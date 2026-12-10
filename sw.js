/**
 * Service Worker PWA versionné — Mots à croquer (Édition 2026-2027)
 * Permet le fonctionnement hors ligne après premier chargement pour toutes les données,
 * les 39 illustrations officielles et les 10 activités (Section 14).
 */

const CACHE_NAME = 'mots-a-croquer-2026-2027-v3';

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/tokens.css',
  './styles/base.css',
  './styles/components.css',
  './styles/activities.css',
  './js/app.js',
  './js/config/appConfig.js',
  './js/data/wordRepository.js',
  './js/data/distractors.js',
  './js/audio/frenchSpelling.js',
  './js/audio/speechEngine.js',
  './js/audio/soundEffects.js',
  './js/core/correction.js',
  './js/core/spacedRepetition.js',
  './js/core/progression.js',
  './js/core/storage.js',
  './js/core/sessionManager.js',
  './js/components/uiUtils.js',
  './js/components/frenchKeyboard.js',
  './js/components/wordFeedback.js',
  './js/components/sessionSummary.js',
  './js/components/tutorialModal.js',
  './js/components/header.js',
  './js/pages/homePage.js',
  './js/pages/levelPage.js',
  './js/pages/activityShell.js',
  './js/pages/progressPage.js',
  './js/pages/parentPage.js',
  './js/pages/settingsPage.js',
  './js/activities/activityHelpers.js',
  './js/activities/menuActivity.js',
  './js/activities/dicteeActivity.js',
  './js/activities/saladeActivity.js',
  './js/activities/ingredientActivity.js',
  './js/activities/mystereActivity.js',
  './js/activities/piegesActivity.js',
  './js/activities/brigadeActivity.js',
  './js/activities/erreursActivity.js',
  './js/activities/spellingBeeActivity.js',
  './js/activities/aVosLettresActivity.js',
  './data/2026-2027/edition.json',
  './data/2026-2027/pronunciation-audit.json',
  './data/2026-2027/cp.json',
  './data/2026-2027/ce1.json',
  './data/2026-2027/ce2.json',
  './data/2026-2027/cm1.json',
  './data/2026-2027/cm2.json',
  './data/2026-2027/6e.json',
  './data/2026-2027/5e.json',
  './data/2026-2027/4e.json',
  './assets/logo/logo-officiel.png',
  './assets/niveaux/cp.png',
  './assets/niveaux/ce1.png',
  './assets/niveaux/ce2.png',
  './assets/niveaux/cm1.png',
  './assets/niveaux/cm2.png',
  './assets/niveaux/6e.png',
  './assets/niveaux/5e.png',
  './assets/niveaux/4e.png',
  './assets/paliers/palier-1.png',
  './assets/paliers/palier-2.png',
  './assets/paliers/palier-3.png',
  './assets/paliers/palier-4.png',
  './assets/activites/menu.png',
  './assets/activites/dictee.png',
  './assets/activites/salade.png',
  './assets/activites/ingredient.png',
  './assets/activites/mystere.png',
  './assets/activites/pieges.png',
  './assets/activites/brigade.png',
  './assets/activites/erreurs.png',
  './assets/activites/spelling-bee.png',
  './assets/activites/a-vos-lettres.png',
  './assets/badges/apprenti.png',
  './assets/badges/commis.png',
  './assets/badges/chef-de-partie.png',
  './assets/badges/sous-chef.png',
  './assets/badges/chef-etoile.png',
  './assets/badges/maitre-des-mots.png',
  './assets/navigation/accueil.png',
  './assets/navigation/retour.png',
  './assets/navigation/suivant.png',
  './assets/navigation/recommencer.png',
  './assets/navigation/parametres.png',
  './assets/navigation/progression.png',
  './assets/navigation/objectifs.png',
  './assets/navigation/points.png',
  './assets/navigation/favoris.png',
  './assets/navigation/classement.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isCode = /\.(html|js|css)$/i.test(url.pathname) || url.pathname.endsWith('/');

  if (isCode) {
    // Network-first pour HTML/JS/CSS : mises à jour immédiates en ligne, repli cache hors ligne
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Cache-first pour les JSON officiels et les 39 images PNG
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        if (!response || response.status !== 200 || response.type !== 'basic') {
          return response;
        }
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      });
    })
  );
});
