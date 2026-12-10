/**
 * Tableau de bord « Ma progression » (Section 11)
 * - Statistiques strictement séparées par niveau
 * - Quatre statuts cliquables (cliquer une catégorie lance une session ciblée)
 * - Barres de progression par palier
 * - Collection des 6 badges + prochain objectif
 * - Statistiques grammaticales séparées (La brigade des mots)
 * - Favoris, listes personnalisées, révisions dues, historique des erreurs et résultats récents
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { loadLevelWords } from '../data/wordRepository.js';
import { getActiveProfile, isFavorite, deleteCustomList } from '../core/storage.js';
import { getLevelStats, getWordRecord, WORD_STATUS, STATUS_LABELS } from '../core/progression.js';
import { escapeHtml, formatShortDate } from '../components/uiUtils.js';

export async function renderProgressPage(container, { state, navigate, initialLevel = null }) {
  const profile = getActiveProfile(state);
  let selectedLevel = initialLevel || profile.lastLevelSlug || 'cp';

  async function draw() {
    const levelCfg = getLevelConfig(selectedLevel);
    container.innerHTML = `<div class="card"><p style="margin:0;">Chargement de la progression ${escapeHtml(levelCfg.label)}…</p></div>`;

    const words = await loadLevelWords(levelCfg.slug);
    const stats = getLevelStats(profile, levelCfg.slug, words);
    const favWords = words.filter((w) => isFavorite(profile, w.id));
    const customLists = (profile.customLists || []).filter((l) => l.levelSlug === levelCfg.slug);

    // Historique des erreurs consultable (sans diagnostic automatique, Section 9)
    const errorRecords = words
      .map((w) => ({ word: w, rec: getWordRecord(profile, levelCfg.slug, w.id) }))
      .filter((x) => x.rec && x.rec.errorCount > 0)
      .sort((a, b) => (b.rec.lastPracticedAt || 0) - (a.rec.lastPracticedAt || 0));

    const levelTabs = APP_CONFIG.levels.map((l) => `
      <button type="button" class="btn btn-sm ${l.slug === levelCfg.slug ? 'btn-primary' : ''}" data-prog-level="${l.slug}">
        ${l.label}
      </button>
    `).join('');

    const statusCards = [
      WORD_STATUS.MAITRISE,
      WORD_STATUS.EN_COURS,
      WORD_STATUS.A_RETRAVAILLER,
      WORD_STATUS.A_DECOUVRIR
    ].map((st) => {
      const info = STATUS_LABELS[st];
      const count = stats.counts[st];
      return `
        <button type="button" class="status-card-btn status-card-btn--${st}" data-launch-status="${st}" aria-label="${info.label} : ${count} mots. Cliquer pour lancer une session.">
          <span class="status-pill status-pill--${st}">${info.symbol} ${info.label}</span>
          <span style="font-size:var(--text-2xl);font-weight:800;">${count} <span style="font-size:var(--text-sm);opacity:0.75;">/ 100</span></span>
          <span style="font-size:var(--text-xs);font-weight:700;color:var(--color-sky-dark);">Cliquer pour travailler →</span>
        </button>
      `;
    }).join('');

    const palierBars = APP_CONFIG.paliers.map((p) => {
      const ps = stats.byPalier[p.id];
      const pct = ps.total > 0 ? Math.round((ps.mastered / ps.total) * 100) : 0;
      return `
        <div style="margin-bottom:var(--space-4);">
          <div style="display:flex;justify-content:space-between;font-size:var(--text-sm);font-weight:700;margin-bottom:6px;">
            <span>${p.label} (mots ${p.range})</span>
            <span>★ ${ps.mastered} / ${ps.total} maîtrisés · ${ps.inProgress} en cours · ${ps.rework} à retravailler</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
      `;
    }).join('');

    const badgesHtml = APP_CONFIG.badges.map((b) => {
      const unlocked = stats.badgesUnlocked.includes(b.id);
      return `
        <div class="badge-card ${unlocked ? '' : 'badge-card--locked'}">
          <img src="${b.icon}" alt="${escapeHtml(b.label)}" />
          <strong>${escapeHtml(b.label)}</strong>
          <span style="font-size:var(--text-xs);">${b.threshold} mots maîtrisés</span>
          <span class="status-pill ${unlocked ? 'status-pill--maitrise' : 'status-pill--a_decouvrir'}">
            ${unlocked ? '★ Acquis' : 'À débloquer'}
          </span>
        </div>
      `;
    }).join('');

    const nextGoalText = stats.nextBadge
      ? `Prochain badge : ${stats.nextBadge.label} (${Math.max(0, stats.nextBadge.threshold - stats.counts.maitrise)} mot(s) maîtrisé(s) restant(s))`
      : 'Tous les badges de ce niveau sont acquis !';

    const grammarPct = stats.grammarStats.attempts > 0
      ? Math.round((stats.grammarStats.correct / stats.grammarStats.attempts) * 100)
      : null;

    container.innerHTML = `
      <section aria-labelledby="progress-heading">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:var(--space-4);">
          <div>
            <h1 id="progress-heading" style="margin:0;">Ma progression — ${escapeHtml(profile.name)}</h1>
            <p style="margin:4px 0 0;font-size:var(--text-sm);opacity:0.85;">
              Édition ${APP_CONFIG.edition} · Points du niveau ${escapeHtml(levelCfg.label)} : <strong>${stats.points}</strong> (total profil : ${profile.totalPoints || 0})
            </p>
          </div>
          <button type="button" class="btn btn-sm" id="btn-prog-level-go">
            Aller à la classe ${escapeHtml(levelCfg.label)} →
          </button>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:var(--space-6);" role="tablist" aria-label="Choisir une classe">
          ${levelTabs}
        </div>

        <div class="alert-box alert-box--info" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <strong>🎯 ${escapeHtml(nextGoalText)}</strong><br />
            <span style="font-size:var(--text-sm);">Révisions dues aujourd’hui : <strong>${stats.dueCount}</strong> mot(s) · Critère de maîtrise : 3 réussites autonomes sur 3 sessions distinctes (≥ 7 jours).</span>
          </div>
          <button type="button" class="btn btn-sm btn-primary" id="btn-launch-due">Lancer ma révision du jour</button>
        </div>

        <h2 style="margin-bottom:var(--space-3);">Statuts des 100 mots (${escapeHtml(levelCfg.label)})</h2>
        <div class="dashboard-grid">
          ${statusCards}
        </div>

        <div class="card" style="margin-bottom:var(--space-6);">
          <h2 style="margin-bottom:var(--space-4);">Avancement par palier</h2>
          ${palierBars}
        </div>

        <div class="card" style="margin-bottom:var(--space-6);">
          <h2 style="margin-bottom:var(--space-4);">Badges de la classe ${escapeHtml(levelCfg.label)}</h2>
          <div class="badges-grid">${badgesHtml}</div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(290px, 1fr));gap:var(--space-5);margin-bottom:var(--space-6);">
          <div class="card">
            <h3 style="margin-bottom:var(--space-3);">Favoris (${favWords.length})</h3>
            ${favWords.length > 0
              ? `
                <p style="font-size:var(--text-sm);margin-top:0;">${favWords.slice(0, 12).map((w) => escapeHtml(w.mot)).join(', ')}${favWords.length > 12 ? '…' : ''}</p>
                <button type="button" class="btn btn-sm btn-gold" id="btn-launch-favs">Travailler mes favoris</button>
              `
              : `<p style="font-size:var(--text-sm);opacity:0.8;margin:0;">Aucun favori dans ce niveau. Ajoute des mots depuis Le menu des mots.</p>`
            }
          </div>

          <div class="card">
            <h3 style="margin-bottom:var(--space-3);">Listes personnalisées (${customLists.length})</h3>
            ${customLists.length > 0
              ? customLists.map((l) => `
                  <div class="switch-row">
                    <span><strong>${escapeHtml(l.name)}</strong> (${l.wordIds.length} mots)</span>
                    <div style="display:flex;gap:6px;">
                      <button type="button" class="btn btn-sm btn-sky" data-launch-list="${escapeHtml(l.id)}">Travailler</button>
                      <button type="button" class="btn btn-sm btn-ghost" data-del-list="${escapeHtml(l.id)}" aria-label="Supprimer la liste ${escapeHtml(l.name)}">✕</button>
                    </div>
                  </div>
                `).join('')
              : `<p style="font-size:var(--text-sm);opacity:0.8;margin:0;">Crée tes propres listes depuis Le menu des mots (+ Liste).</p>`
            }
          </div>

          <div class="card">
            <h3 style="margin-bottom:var(--space-3);">Grammaire (La brigade des mots)</h3>
            ${stats.grammarStats.attempts > 0
              ? `<p style="margin:0;"><strong>${stats.grammarStats.correct} / ${stats.grammarStats.attempts}</strong> réponses exactes (${grammarPct} %).<br /><span style="font-size:var(--text-xs);opacity:0.8;">Suivi séparé de la maîtrise orthographique.</span></p>`
              : `<p style="font-size:var(--text-sm);opacity:0.8;margin:0;">Aucune session de grammaire enregistrée pour cette classe.</p>`
            }
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:var(--space-5);">
          <div class="card">
            <h3 style="margin-bottom:var(--space-3);">Historique des erreurs (${errorRecords.length})</h3>
            ${errorRecords.length > 0
              ? `
                <ul style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:var(--text-sm);">
                  ${errorRecords.slice(0, 15).map(({ word, rec }) => `
                    <li><strong>${escapeHtml(word.mot)}</strong> — ${rec.errorCount} erreur(s) · dernier essai : ${formatShortDate(rec.lastPracticedAt)}</li>
                  `).join('')}
                </ul>
                <button type="button" class="btn btn-sm btn-danger" id="btn-launch-errors" style="margin-top:12px;">Réviser mes erreurs</button>
              `
              : `<p style="font-size:var(--text-sm);opacity:0.8;margin:0;">Aucune erreur enregistrée sur cette classe.</p>`
            }
          </div>

          <div class="card">
            <h3 style="margin-bottom:var(--space-3);">Sessions récentes</h3>
            ${stats.recentSessions.length > 0
              ? `
                <ul style="margin:0;padding-left:20px;display:grid;gap:6px;font-size:var(--text-sm);">
                  ${stats.recentSessions.slice(0, 10).map((s) => `
                    <li><strong>${escapeHtml(s.activityTitle)}</strong> : ${s.firstAttemptCorrect}/${s.distinctWordsCount} · +${s.pointsEarned} pts (${formatShortDate(s.completedAt)})</li>
                  `).join('')}
                </ul>
              `
              : `<p style="font-size:var(--text-sm);opacity:0.8;margin:0;">Aucune session terminée pour le moment dans cette classe.</p>`
            }
          </div>
        </div>
      </section>
    `;

    container.querySelectorAll('[data-prog-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedLevel = btn.getAttribute('data-prog-level');
        draw();
      });
    });

    container.querySelector('#btn-prog-level-go')?.addEventListener('click', () => navigate(`#/niveau/${levelCfg.slug}`));
    container.querySelector('#btn-launch-due')?.addEventListener('click', () => navigate(`#/activite/${levelCfg.slug}/dictee?mode=due`));
    container.querySelector('#btn-launch-favs')?.addEventListener('click', () => navigate(`#/activite/${levelCfg.slug}/dictee?mode=favorites`));
    container.querySelector('#btn-launch-errors')?.addEventListener('click', () => navigate(`#/activite/${levelCfg.slug}/erreurs?mode=difficult`));

    container.querySelectorAll('[data-launch-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const st = btn.getAttribute('data-launch-status');
        navigate(`#/activite/${levelCfg.slug}/dictee?mode=status&status=${st}`);
      });
    });

    container.querySelectorAll('[data-launch-list]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.getAttribute('data-launch-list');
        navigate(`#/activite/${levelCfg.slug}/dictee?mode=customList&list=${encodeURIComponent(lid)}`);
      });
    });

    container.querySelectorAll('[data-del-list]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const lid = btn.getAttribute('data-del-list');
        if (confirm('Supprimer cette liste personnalisée ?')) {
          deleteCustomList(state, lid);
          draw();
        }
      });
    });
  }

  draw();
}
