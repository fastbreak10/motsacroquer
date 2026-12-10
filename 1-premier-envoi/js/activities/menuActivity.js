/**
 * Activité 1 — Le menu des mots (Section 5.1)
 * - Fiche avec mot, nature, définition officielle, numéro, palier, audio du mot et de son épellation, favoris, listes perso
 * - Ordre officiel, alphabétique ou aléatoire
 * - Recherche et filtres par palier, nature et statut
 * - Mode Cartes mémoire avec mot masqué puis révélé
 * - Consultation ≠ maîtrise
 */

import { APP_CONFIG } from '../config/appConfig.js';
import { speechEngine } from '../audio/speechEngine.js';
import { decomposeWordForSpelling } from '../audio/frenchSpelling.js';
import { getActiveProfile, toggleFavorite, isFavorite, createCustomList, toggleWordInCustomList } from '../core/storage.js';
import { getWordStatus, STATUS_LABELS, WORD_STATUS, recordAttempt } from '../core/progression.js';
import { shuffleArray } from '../core/sessionManager.js';
import { renderActivityTopbar, bindActivityTopbar, renderAudioStatusNotice } from './activityHelpers.js';
import { escapeHtml, openModal, closeModal } from '../components/uiUtils.js';

export function mountMenuActivity(container, { levelSlug, allWords, selectedPaliers, state, navigate }) {
  const profile = getActiveProfile(state);

  let viewMode = 'list'; // 'list' | 'flashcards'
  let searchQuery = '';
  let palierFilter = selectedPaliers.length === 1 ? String(selectedPaliers[0]) : 'selected';
  let natureFilter = 'all';
  let statusFilter = 'all';
  let orderMode = 'official'; // 'official' | 'alpha' | 'random'
  let randomSeededOrder = shuffleArray(allWords.map((w) => w.id));

  // État cartes mémoire
  let fcIndex = 0;
  let fcRevealed = false;
  let spellingActiveIndex = -1;

  function getFilteredWords() {
    const palSet = new Set(selectedPaliers.map(Number));
    let list = allWords.filter((w) => {
      if (palierFilter === 'selected') {
        if (!palSet.has(w.palier)) return false;
      } else if (palierFilter !== 'all') {
        if (w.palier !== Number(palierFilter)) return false;
      }
      if (natureFilter !== 'all' && w.nature !== natureFilter) return false;
      if (statusFilter === 'favorites') {
        if (!isFavorite(profile, w.id)) return false;
      } else if (statusFilter !== 'all') {
        if (getWordStatus(profile, levelSlug, w.id) !== statusFilter) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const inWord = w.mot.toLowerCase().includes(q);
        const inDef = w.definition.toLowerCase().includes(q);
        if (!inWord && !inDef) return false;
      }
      return true;
    });

    if (orderMode === 'official') {
      list.sort((a, b) => a.numero - b.numero);
    } else if (orderMode === 'alpha') {
      list.sort((a, b) => a.mot.localeCompare(b.mot, 'fr'));
    } else if (orderMode === 'random') {
      const rank = new Map(randomSeededOrder.map((id, i) => [id, i]));
      list.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
    }
    return list;
  }

  function openCustomListPicker(word) {
    const lists = (profile.customLists || []).filter((l) => l.levelSlug === levelSlug);
    const itemsHtml = lists.length
      ? lists.map((l) => {
          const checked = l.wordIds.includes(word.id);
          return `
            <div class="switch-row">
              <strong>${escapeHtml(l.name)}</strong>
              <button type="button" class="btn btn-sm ${checked ? 'btn-mint' : ''}" data-toggle-list="${escapeHtml(l.id)}">
                ${checked ? '✓ Dans la liste' : '+ Ajouter'}
              </button>
            </div>
          `;
        }).join('')
      : `<p style="font-size:var(--text-sm);opacity:0.8;">Aucune liste personnalisée dans ce niveau pour le moment.</p>`;

    openModal({
      title: `Listes personnalisées — « ${word.mot} »`,
      bodyHtml: `
        <div style="margin-bottom:16px;">${itemsHtml}</div>
        <form id="form-new-custom-list" style="display:flex;gap:8px;flex-wrap:wrap;">
          <label for="custom-list-name" class="sr-only">Nom de la nouvelle liste</label>
          <input id="custom-list-name" class="input-field" type="text" maxlength="48" placeholder="Ex. Mots avec accents, Semaine 1…" style="flex:1;min-width:180px;" required />
          <button type="submit" class="btn btn-primary btn-sm">Créer et ajouter</button>
        </form>
      `,
      footerHtml: `<button type="button" class="btn btn-sm" data-modal-close>Fermer</button>`,
      onMount: (dialog) => {
        dialog.querySelectorAll('[data-toggle-list]').forEach((btn) => {
          btn.addEventListener('click', () => {
            toggleWordInCustomList(state, btn.getAttribute('data-toggle-list'), word.id);
            openCustomListPicker(word);
          });
        });
        dialog.querySelector('#form-new-custom-list')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = dialog.querySelector('#custom-list-name').value.trim();
          if (!name) return;
          createCustomList(state, name, levelSlug, [word.id]);
          closeModal();
          render();
        });
      }
    });
  }

  function render() {
    const filtered = getFilteredWords();
    if (fcIndex >= filtered.length) fcIndex = 0;

    const natures = ['nom masculin', 'nom féminin', 'verbe', 'adjectif', 'adverbe'];

    const modeToggleHtml = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:var(--space-4);">
        <button type="button" class="btn btn-sm ${viewMode === 'list' ? 'btn-primary' : ''}" data-view-mode="list" aria-pressed="${viewMode === 'list'}">
          Fiches (${filtered.length})
        </button>
        <button type="button" class="btn btn-sm ${viewMode === 'flashcards' ? 'btn-primary' : ''}" data-view-mode="flashcards" aria-pressed="${viewMode === 'flashcards'}">
          Cartes mémoire
        </button>
        <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm ${orderMode === 'official' ? 'btn-mint' : ''}" data-order="official">Ordre officiel</button>
          <button type="button" class="btn btn-sm ${orderMode === 'alpha' ? 'btn-mint' : ''}" data-order="alpha">A → Z</button>
          <button type="button" class="btn btn-sm ${orderMode === 'random' ? 'btn-mint' : ''}" data-order="random">Aléatoire</button>
        </div>
      </div>
    `;

    const toolbarHtml = `
      <div class="menu-toolbar">
        <div>
          <label for="menu-search" class="sr-only">Rechercher un mot ou une définition</label>
          <input id="menu-search" class="input-field" type="search" value="${escapeHtml(searchQuery)}" placeholder="Rechercher un mot ou une définition…" />
        </div>
        <div>
          <label for="menu-filter-palier" class="sr-only">Filtrer par palier</label>
          <select id="menu-filter-palier" class="select-field">
            <option value="selected" ${palierFilter === 'selected' ? 'selected' : ''}>Paliers sélectionnés (${selectedPaliers.join(', ') || 'aucun'})</option>
            <option value="all" ${palierFilter === 'all' ? 'selected' : ''}>Tous les paliers (1–100)</option>
            ${APP_CONFIG.paliers.map((p) => `<option value="${p.id}" ${palierFilter === String(p.id) ? 'selected' : ''}>${p.label} (${p.range})</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="menu-filter-nature" class="sr-only">Filtrer par nature grammaticale</label>
          <select id="menu-filter-nature" class="select-field">
            <option value="all" ${natureFilter === 'all' ? 'selected' : ''}>Toutes les natures</option>
            ${natures.map((n) => `<option value="${n}" ${natureFilter === n ? 'selected' : ''}>${n}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="menu-filter-status" class="sr-only">Filtrer par statut</label>
          <select id="menu-filter-status" class="select-field">
            <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>Tous les statuts</option>
            <option value="${WORD_STATUS.A_DECOUVRIR}" ${statusFilter === WORD_STATUS.A_DECOUVRIR ? 'selected' : ''}>À découvrir</option>
            <option value="${WORD_STATUS.A_RETRAVAILLER}" ${statusFilter === WORD_STATUS.A_RETRAVAILLER ? 'selected' : ''}>À retravailler</option>
            <option value="${WORD_STATUS.EN_COURS}" ${statusFilter === WORD_STATUS.EN_COURS ? 'selected' : ''}>En cours</option>
            <option value="${WORD_STATUS.MAITRISE}" ${statusFilter === WORD_STATUS.MAITRISE ? 'selected' : ''}>Maîtrisé</option>
            <option value="favorites" ${statusFilter === 'favorites' ? 'selected' : ''}>Favoris uniquement</option>
          </select>
        </div>
      </div>
    `;

    let bodyHtml = '';
    if (filtered.length === 0) {
      bodyHtml = `
        <div class="empty-state">
          <h3>Aucun mot ne correspond à ces filtres</h3>
          <p>Essaie d’élargir ta recherche ou de réinitialiser les filtres pour afficher les mots officiels du niveau.</p>
          <button type="button" class="btn btn-primary" id="btn-reset-menu-filters">Réinitialiser les filtres</button>
        </div>
      `;
    } else if (viewMode === 'list') {
      bodyHtml = `
        <p style="font-size:var(--text-xs);opacity:0.8;margin:0 0 var(--space-3);">
          Note : la consultation d’une fiche t’aide à mémoriser, mais seule une réussite écrite autonome compte pour la maîtrise officielle.
        </p>
        <div class="word-list">
          ${filtered.map((w) => {
            const st = getWordStatus(profile, levelSlug, w.id);
            const stInfo = STATUS_LABELS[st];
            const fav = isFavorite(profile, w.id);
            return `
              <article class="word-card" aria-label="Mot ${escapeHtml(w.mot)}">
                <div>
                  <div class="word-card-top">
                    <div>
                      <span style="font-size:var(--text-xs);font-weight:700;opacity:0.75;">N° ${w.numero} · Palier ${w.palier}</span>
                      <h2 class="word-card-term">${escapeHtml(w.mot)}</h2>
                      <span class="word-card-nature">${escapeHtml(w.nature)}</span>
                    </div>
                    <span class="status-pill status-pill--${st}">${stInfo.symbol} ${stInfo.label}</span>
                  </div>
                  <p class="word-card-def" style="margin-top:10px;">${escapeHtml(w.definition)}</p>
                </div>

                <div class="word-card-actions">
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm btn-sky" data-speak-word="${escapeHtml(w.id)}" aria-label="Écouter le mot ${escapeHtml(w.mot)}">🔊 Mot</button>
                    <button type="button" class="btn btn-sm" data-spell-word="${escapeHtml(w.id)}" aria-label="Écouter l'épellation de ${escapeHtml(w.mot)}">🔤 Épeler</button>
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="btn btn-sm ${fav ? 'btn-gold' : ''}" data-fav-word="${escapeHtml(w.id)}" aria-pressed="${fav}" aria-label="${fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">
                      ${fav ? '★ Favori' : '☆ Favori'}
                    </button>
                    <button type="button" class="btn btn-sm btn-ghost" data-list-word="${escapeHtml(w.id)}" aria-label="Gérer les listes pour ${escapeHtml(w.mot)}">+ Liste</button>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    } else {
      // Mode Cartes mémoire : mot masqué puis révélé
      const w = filtered[fcIndex];
      const st = getWordStatus(profile, levelSlug, w.id);
      const stInfo = STATUS_LABELS[st];
      const fav = isFavorite(profile, w.id);
      const masked = Array.from(w.mot).map((c) => (/[-' ]/.test(c) ? c : '•')).join(' ');
      const spellingParts = decomposeWordForSpelling(w.mot);

      bodyHtml = `
        <div class="flashcard-stage">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:var(--space-4);">
            <span style="font-weight:800;font-size:var(--text-sm);">Carte ${fcIndex + 1} / ${filtered.length} · N° ${w.numero} (Palier ${w.palier})</span>
            <span class="status-pill status-pill--${st}">${stInfo.symbol} ${stInfo.label}</span>
          </div>

          <p style="font-size:var(--text-sm);font-weight:700;margin:0 0 8px;">${escapeHtml(w.nature)}</p>
          <p style="font-size:var(--text-lg);max-width:600px;margin:0 auto var(--space-4);">${escapeHtml(w.definition)}</p>

          <div class="audio-controls-bar">
            <button type="button" class="btn btn-sky" id="fc-btn-listen">🔊 Écouter le mot</button>
            <button type="button" class="btn" id="fc-btn-def">🔊 Écouter la définition</button>
            ${fcRevealed ? `<button type="button" class="btn btn-lavender" id="fc-btn-spell">🔤 Épeler lettre par lettre</button>` : ''}
          </div>

          ${fcRevealed
            ? `
              <div class="flashcard-word-revealed">${escapeHtml(w.mot)}</div>
              <div class="jury-spelling-strip" id="fc-spelling-strip">
                ${spellingParts.map((p, i) => `
                  <span class="jury-letter-chip" style="${i === spellingActiveIndex ? 'background:var(--color-gold);' : ''}">
                    ${escapeHtml(p.char === ' ' ? '␣' : p.char)}
                    <small>${escapeHtml(p.displayName)}</small>
                  </span>
                `).join('')}
              </div>
            `
            : `
              <div>
                <div class="flashcard-word-masked" aria-label="Mot masqué de ${Array.from(w.mot).length} caractères">${escapeHtml(masked)}</div>
              </div>
              <button type="button" class="btn btn-gold btn-lg" id="fc-btn-reveal">Révéler le mot</button>
            `
          }

          <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap;margin-top:var(--space-6);">
            <button type="button" class="btn" id="fc-btn-prev" ${fcIndex === 0 ? 'disabled' : ''}>
              <img class="btn-icon-img" src="${APP_CONFIG.navIcons.retour}" alt="" />
              Précédent
            </button>
            <button type="button" class="btn ${fav ? 'btn-gold' : ''}" id="fc-btn-fav" aria-pressed="${fav}">
              ${fav ? '★ Favori' : '☆ Favori'}
            </button>
            <button type="button" class="btn btn-primary" id="fc-btn-next" ${fcIndex >= filtered.length - 1 ? 'disabled' : ''}>
              Suivant
              <img class="btn-icon-img" src="${APP_CONFIG.navIcons.suivant}" alt="" />
            </button>
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <section aria-label="Le menu des mots">
        ${renderActivityTopbar({ activityId: 'menu', levelSlug })}
        ${renderAudioStatusNotice()}
        ${modeToggleHtml}
        ${toolbarHtml}
        ${bodyHtml}
      </section>
    `;

    bindActivityTopbar(container, { activityId: 'menu', levelSlug, state, navigate });

    // Mode & ordre
    container.querySelectorAll('[data-view-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        speechEngine.stop();
        viewMode = btn.getAttribute('data-view-mode');
        fcRevealed = false;
        render();
      });
    });

    container.querySelectorAll('[data-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        orderMode = btn.getAttribute('data-order');
        if (orderMode === 'random') randomSeededOrder = shuffleArray(allWords.map((w) => w.id));
        fcIndex = 0;
        fcRevealed = false;
        render();
      });
    });

    // Recherche & filtres
    const searchEl = container.querySelector('#menu-search');
    searchEl?.addEventListener('input', (e) => {
      const pos = e.target.selectionStart;
      searchQuery = e.target.value;
      fcIndex = 0;
      render();
      const nextSearch = container.querySelector('#menu-search');
      if (nextSearch) {
        nextSearch.focus();
        try { nextSearch.setSelectionRange(pos, pos); } catch (_) { /* ignore */ }
      }
    });

    container.querySelector('#menu-filter-palier')?.addEventListener('change', (e) => {
      palierFilter = e.target.value;
      fcIndex = 0;
      render();
    });
    container.querySelector('#menu-filter-nature')?.addEventListener('change', (e) => {
      natureFilter = e.target.value;
      fcIndex = 0;
      render();
    });
    container.querySelector('#menu-filter-status')?.addEventListener('change', (e) => {
      statusFilter = e.target.value;
      fcIndex = 0;
      render();
    });

    container.querySelector('#btn-reset-menu-filters')?.addEventListener('click', () => {
      searchQuery = '';
      palierFilter = 'all';
      natureFilter = 'all';
      statusFilter = 'all';
      render();
    });

    // Actions fiches
    const byId = new Map(allWords.map((w) => [w.id, w]));
    container.querySelectorAll('[data-speak-word]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = byId.get(btn.getAttribute('data-speak-word'));
        if (!w) return;
        recordAttempt(profile, { wordId: w.id, levelSlug, activity: 'menu', skillType: 'consultation', outcome: 'consulted', sessionId: 'menu' });
        speechEngine.speakWord(w.mot);
      });
    });

    container.querySelectorAll('[data-spell-word]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = byId.get(btn.getAttribute('data-spell-word'));
        if (!w) return;
        recordAttempt(profile, { wordId: w.id, levelSlug, activity: 'menu', skillType: 'consultation', outcome: 'consulted', sessionId: 'menu' });
        speechEngine.spellWord(w.mot);
      });
    });

    container.querySelectorAll('[data-fav-word]').forEach((btn) => {
      btn.addEventListener('click', () => {
        toggleFavorite(state, btn.getAttribute('data-fav-word'));
        render();
      });
    });

    container.querySelectorAll('[data-list-word]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = byId.get(btn.getAttribute('data-list-word'));
        if (w) openCustomListPicker(w);
      });
    });

    // Actions cartes mémoire
    if (viewMode === 'flashcards' && filtered.length > 0) {
      const w = filtered[fcIndex];
      container.querySelector('#fc-btn-listen')?.addEventListener('click', () => speechEngine.speakWord(w.mot));
      container.querySelector('#fc-btn-def')?.addEventListener('click', () => speechEngine.speakDefinition(w.definition));
      container.querySelector('#fc-btn-reveal')?.addEventListener('click', () => {
        fcRevealed = true;
        recordAttempt(profile, { wordId: w.id, levelSlug, activity: 'menu', skillType: 'consultation', outcome: 'consulted', sessionId: 'menu' });
        render();
      });
      container.querySelector('#fc-btn-spell')?.addEventListener('click', () => {
        speechEngine.spellWord(w.mot, {
          onLetter: (idx) => {
            spellingActiveIndex = idx;
            const chips = container.querySelectorAll('#fc-spelling-strip .jury-letter-chip');
            chips.forEach((el, i) => {
              el.style.background = i === idx ? 'var(--color-gold)' : 'var(--color-white)';
            });
          }
        });
      });
      container.querySelector('#fc-btn-fav')?.addEventListener('click', () => {
        toggleFavorite(state, w.id);
        render();
      });
      container.querySelector('#fc-btn-prev')?.addEventListener('click', () => {
        speechEngine.stop();
        if (fcIndex > 0) {
          fcIndex--;
          fcRevealed = false;
          spellingActiveIndex = -1;
          render();
        }
      });
      container.querySelector('#fc-btn-next')?.addEventListener('click', () => {
        speechEngine.stop();
        if (fcIndex < filtered.length - 1) {
          fcIndex++;
          fcRevealed = false;
          spellingActiveIndex = -1;
          render();
        }
      });
    }
  }

  render();
}
