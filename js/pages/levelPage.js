/**
 * Page Niveau : sélection simultanée des 4 paliers (tous cochés par défaut),
 * compteur de mots, favoris, révision du jour, sessions intelligentes et 10 activités (Section 4).
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { loadLevelWords, filterWordsByPaliers } from '../data/wordRepository.js';
import { getActiveProfile, getSelectedPaliers, setSelectedPaliers, isFavorite } from '../core/storage.js';
import { getLevelStats } from '../core/progression.js';
import { escapeHtml, announce } from '../components/uiUtils.js';

export async function renderLevelPage(container, { levelSlug, state, navigate }) {
  const levelCfg = getLevelConfig(levelSlug);
  const profile = getActiveProfile(state);

  container.innerHTML = `<div class="card"><p style="margin:0;">Chargement des 100 mots de ${escapeHtml(levelCfg.label)}…</p></div>`;

  let allWords;
  try {
    allWords = await loadLevelWords(levelCfg.slug);
  } catch (err) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Impossible de charger le niveau ${escapeHtml(levelCfg.label)}</h3>
        <p>${escapeHtml(err.message)}</p>
        <button type="button" class="btn btn-primary" id="btn-back-home-err">Retour à l’accueil</button>
      </div>
    `;
    container.querySelector('#btn-back-home-err')?.addEventListener('click', () => navigate('#/'));
    return;
  }

  const draw = () => {
    const selectedPaliers = getSelectedPaliers(profile, levelCfg.slug);
    const selectedWords = filterWordsByPaliers(allWords, selectedPaliers);
    const stats = getLevelStats(profile, levelCfg.slug, allWords);
    const favCount = allWords.filter((w) => isFavorite(profile, w.id)).length;
    const allChecked = selectedPaliers.length === 4;

    const paliersHtml = APP_CONFIG.paliers.map((p) => {
      const checked = selectedPaliers.includes(p.id);
      const pStat = stats.byPalier[p.id];
      return `
        <button
          type="button"
          class="palier-toggle"
          data-palier-id="${p.id}"
          aria-pressed="${checked ? 'true' : 'false'}"
          aria-label="${p.label}, mots ${p.range}, ${checked ? 'sélectionné' : 'non sélectionné'}, ${pStat.mastered} sur ${pStat.total} maîtrisés"
        >
          <span class="palier-toggle-check" aria-hidden="true">${checked ? '✓' : ''}</span>
          <img class="palier-icon" src="${p.icon}" alt="" />
          <span class="palier-title">${p.label}</span>
          <span class="palier-range">Mots ${p.range} · ★ ${pStat.mastered}/${pStat.total}</span>
        </button>
      `;
    }).join('');

    const activitiesHtml = APP_CONFIG.activities.map((act) => {
      const disabled = selectedWords.length === 0 && act.id !== 'erreurs';
      const isIntegrated = act.integratedTitle;

      // Exception validée Section 3 : a-vos-lettres.png possède déjà son titre intégré !
      // On ne duplique PAS le titre visuellement, tout en gardant un h3 sr-only accessible.
      const cardInner = isIntegrated
        ? `
          <img class="activity-card-icon" src="${act.icon}" alt="${escapeHtml(act.title)}" />
          <h3 class="sr-only">${escapeHtml(act.title)}</h3>
          <p class="activity-card-desc">${escapeHtml(act.shortDesc)}</p>
        `
        : `
          <img class="activity-card-icon" src="${act.icon}" alt="" />
          <h3 class="activity-card-title">${escapeHtml(act.title)}</h3>
          <p class="activity-card-desc">${escapeHtml(act.shortDesc)}</p>
        `;

      return `
        <button
          type="button"
          class="activity-card${isIntegrated ? ' activity-card--integrated-title' : ''}"
          data-activity-id="${act.id}"
          ${disabled ? 'disabled' : ''}
          aria-label="${escapeHtml(act.title)} : ${escapeHtml(act.shortDesc)}"
        >
          ${cardInner}
        </button>
      `;
    }).join('');

    const levelSwitcherOptions = APP_CONFIG.levels
      .map((l) => `<option value="${l.slug}" ${l.slug === levelCfg.slug ? 'selected' : ''}>${l.label}</option>`)
      .join('');

    container.innerHTML = `
      <div class="level-header-bar">
        <div class="level-identity">
          <img src="${levelCfg.icon}" alt="" />
          <div>
            <h1 style="margin:0;">Classe de ${escapeHtml(levelCfg.label)}</h1>
            <p style="margin:4px 0 0;font-size:var(--text-sm);opacity:0.85;">
              ★ ${stats.counts.maitrise} / 100 maîtrisés · ${stats.points} points · ${stats.badgesUnlocked.length} / 6 badges
            </p>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <label for="quick-level-switch" class="sr-only">Changer de classe</label>
          <select id="quick-level-switch" class="select-field" style="width:auto;min-width:110px;">
            ${levelSwitcherOptions}
          </select>
          <button type="button" class="btn btn-sm" id="btn-back-home">
            <img class="btn-icon-img" src="${APP_CONFIG.navIcons.retour}" alt="" />
            Classes
          </button>
        </div>
      </div>

      <section class="paliers-section" aria-labelledby="paliers-heading">
        <div class="section-header-row">
          <h2 id="paliers-heading" style="margin:0;">1. Choisis tes paliers</h2>
          <button type="button" class="btn btn-sm btn-ghost" id="btn-toggle-all-paliers">
            ${allChecked ? 'Tout décocher' : 'Tout sélectionner (1–100)'}
          </button>
        </div>

        <div class="paliers-grid">${paliersHtml}</div>

        <div class="selection-summary-bar" role="status" aria-live="polite">
          <div class="word-counter-badge">
            <span class="word-counter-pill">${selectedWords.length}</span>
            <span>mot${selectedWords.length > 1 ? 's' : ''} sélectionné${selectedWords.length > 1 ? 's' : ''}</span>
          </div>
          ${selectedWords.length === 0
            ? `<span style="color:var(--color-red-dark);font-weight:700;">Sélectionne au moins un palier pour lancer une activité.</span>`
            : `<span style="font-size:var(--text-sm);opacity:0.85;">Ta sélection est conservée quand tu changes d’activité.</span>`
          }
        </div>
      </section>

      <section aria-label="Raccourcis de révision intelligente" style="margin-bottom:var(--space-6);">
        <div class="smart-sessions-row">
          <button type="button" class="smart-chip" data-smart-mode="due">
            <img src="${APP_CONFIG.navIcons.objectifs}" alt="" />
            <span>Ma révision du jour</span>
            <span class="smart-chip-count">${stats.dueCount}</span>
          </button>
          <button type="button" class="smart-chip" data-smart-mode="difficult">
            <img src="./assets/activites/erreurs.png" alt="" />
            <span>Mes mots difficiles</span>
            <span class="smart-chip-count">${stats.difficultCount}</span>
          </button>
          <button type="button" class="smart-chip" data-smart-mode="new">
            <img src="${APP_CONFIG.navIcons.points}" alt="" />
            <span>Mes nouveaux mots</span>
            <span class="smart-chip-count">${stats.counts.a_decouvrir}</span>
          </button>
          <button type="button" class="smart-chip" data-smart-mode="surprise">
            <img src="${APP_CONFIG.navIcons.classement}" alt="" />
            <span>Menu surprise</span>
          </button>
          <button type="button" class="smart-chip" data-smart-mode="favorites">
            <img src="${APP_CONFIG.navIcons.favoris}" alt="" />
            <span>Mes favoris</span>
            <span class="smart-chip-count">${favCount}</span>
          </button>
        </div>
      </section>

      <section aria-labelledby="activities-heading">
        <div class="section-header-row">
          <h2 id="activities-heading" style="margin:0;">2. Choisis une activité</h2>
        </div>

        ${selectedWords.length === 0 ? `
          <div class="empty-state" style="margin-bottom:var(--space-5);">
            <h3>Aucun palier sélectionné</h3>
            <p>Coche un ou plusieurs paliers ci-dessus (par exemple le Palier 1) pour activer toutes les activités d’entraînement.</p>
            <button type="button" class="btn btn-primary" id="btn-reselect-all">Sélectionner les 4 paliers</button>
          </div>
        ` : ''}

        <div class="activities-grid">
          ${activitiesHtml}
        </div>
      </section>
    `;

    container.querySelector('#quick-level-switch')?.addEventListener('change', (e) => {
      navigate(`#/niveau/${e.target.value}`);
    });

    container.querySelector('#btn-back-home')?.addEventListener('click', () => navigate('#/'));

    container.querySelectorAll('[data-palier-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = Number(btn.getAttribute('data-palier-id'));
        const next = selectedPaliers.includes(pid)
          ? selectedPaliers.filter((x) => x !== pid)
          : [...selectedPaliers, pid];
        setSelectedPaliers(state, levelCfg.slug, next);
        announce(`${filterWordsByPaliers(allWords, next).length} mots sélectionnés`);
        draw();
      });
    });

    const toggleAll = () => {
      const next = allChecked ? [] : [1, 2, 3, 4];
      setSelectedPaliers(state, levelCfg.slug, next);
      draw();
    };
    container.querySelector('#btn-toggle-all-paliers')?.addEventListener('click', toggleAll);
    container.querySelector('#btn-reselect-all')?.addEventListener('click', () => {
      setSelectedPaliers(state, levelCfg.slug, [1, 2, 3, 4]);
      draw();
    });

    container.querySelectorAll('[data-activity-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actId = btn.getAttribute('data-activity-id');
        navigate(`#/activite/${levelCfg.slug}/${actId}`);
      });
    });

    container.querySelectorAll('[data-smart-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-smart-mode');
        if (mode === 'difficult') {
          navigate(`#/activite/${levelCfg.slug}/erreurs?mode=difficult`);
        } else {
          navigate(`#/activite/${levelCfg.slug}/dictee?mode=${mode}`);
        }
      });
    });
  };

  draw();
}
