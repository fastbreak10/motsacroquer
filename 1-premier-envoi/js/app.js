/**
 * Point d'entrée principal & routeur hash de Mots à croquer (Édition 2026-2027)
 */

import { getLevelConfig } from './config/appConfig.js';
import { loadState } from './core/storage.js';
import { speechEngine } from './audio/speechEngine.js';
import { soundEffects } from './audio/soundEffects.js';
import { renderHeader, renderFooter } from './components/header.js';
import { renderHomePage } from './pages/homePage.js';
import { renderLevelPage } from './pages/levelPage.js';
import { renderActivityPage } from './pages/activityShell.js';
import { renderProgressPage } from './pages/progressPage.js';
import { renderParentPage } from './pages/parentPage.js';
import { renderSettingsPage } from './pages/settingsPage.js';

let appState = loadState();

function applySettings() {
  const s = appState.settings;
  document.documentElement.dataset.largeText = s.largeText ? 'true' : 'false';
  document.documentElement.dataset.highContrast = s.highContrast ? 'true' : 'false';
  document.documentElement.dataset.reducedMotion = s.reducedMotion ? 'true' : 'false';
  speechEngine.setRate(s.speechRate);
  soundEffects.setEnabled(s.soundEffects);
}

function parseRoute() {
  const rawHash = window.location.hash || '#/';
  const [pathPart, queryPart] = rawHash.replace(/^#/, '').split('?');
  const parts = pathPart.split('/').filter(Boolean);
  const query = new URLSearchParams(queryPart || '');

  if (parts.length === 0) {
    return { name: 'home', query };
  }
  if (parts[0] === 'niveau' && parts[1]) {
    return { name: 'level', levelSlug: parts[1], query };
  }
  if (parts[0] === 'activite' && parts[1] && parts[2]) {
    return { name: 'activity', levelSlug: parts[1], activityId: parts[2], query };
  }
  if (parts[0] === 'progression') {
    return { name: 'progress', levelSlug: parts[1] || null, query };
  }
  if (parts[0] === 'parent') {
    return { name: 'parent', query };
  }
  if (parts[0] === 'parametres') {
    return { name: 'settings', query };
  }
  return { name: 'home', query };
}

function navigate(hash) {
  speechEngine.stop();
  if (window.location.hash === hash) {
    renderRoute();
  } else {
    window.location.hash = hash;
  }
}

async function renderRoute() {
  speechEngine.stop();
  const route = parseRoute();

  // Appliquer la différenciation d'interface selon la tranche d'âge (Section 6)
  if (route.levelSlug) {
    const lvl = getLevelConfig(route.levelSlug);
    document.documentElement.dataset.ageBand = lvl.ageBand;
  } else {
    delete document.documentElement.dataset.ageBand;
  }

  const headerEl = document.getElementById('app-header');
  const mainEl = document.getElementById('main-content');
  const footerEl = document.getElementById('app-footer');

  renderHeader(headerEl, {
    route,
    state: appState,
    navigate,
    onProfileChange: () => renderRoute()
  });
  renderFooter(footerEl, navigate);

  if (route.name === 'home') {
    renderHomePage(mainEl, { state: appState, navigate });
  } else if (route.name === 'level') {
    await renderLevelPage(mainEl, { levelSlug: route.levelSlug, state: appState, navigate });
  } else if (route.name === 'activity') {
    await renderActivityPage(mainEl, {
      levelSlug: route.levelSlug,
      activityId: route.activityId,
      query: route.query,
      state: appState,
      navigate
    });
  } else if (route.name === 'progress') {
    await renderProgressPage(mainEl, {
      state: appState,
      navigate,
      initialLevel: route.levelSlug
    });
  } else if (route.name === 'parent') {
    renderParentPage(mainEl, { state: appState, navigate });
  } else if (route.name === 'settings') {
    await renderSettingsPage(mainEl, {
      state: appState,
      applySettings,
      onStateReplaced: (newState) => {
        appState = newState;
        applySettings();
        renderRoute();
      },
      navigate
    });
  }

  window.scrollTo({ top: 0, behavior: 'auto' });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Silencieux si l'environnement bloque les SW
    });
  }
}

window.addEventListener('hashchange', renderRoute);
window.addEventListener('DOMContentLoaded', () => {
  applySettings();
  renderRoute();
  registerServiceWorker();
});
