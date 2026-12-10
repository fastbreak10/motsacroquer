/**
 * En-tête de navigation et pied de page discrets (Section 4 & Section 12)
 */

import { APP_CONFIG, getLevelConfig } from '../config/appConfig.js';
import { getActiveProfile, addProfile, switchProfile, deleteProfile } from '../core/storage.js';
import { escapeHtml, openModal, closeModal } from './uiUtils.js';

export function renderHeader(headerEl, { route, state, navigate, onProfileChange }) {
  const profile = getActiveProfile(state);
  const currentLevel = route.levelSlug ? getLevelConfig(route.levelSlug) : null;
  const isHome = route.name === 'home';

  headerEl.innerHTML = `
    <div class="header-inner">
      <div class="header-left">
        <button type="button" class="header-brand" data-nav="home" aria-label="Accueil Mots à croquer">
          <img class="btn-icon-img" src="${APP_CONFIG.navIcons.accueil}" alt="" />
          <span>Mots à croquer</span>
        </button>
        ${currentLevel ? `
          <button type="button" class="header-context-pill" data-nav="level:${currentLevel.slug}" title="Retour au niveau ${currentLevel.label}">
            <img src="${currentLevel.icon}" alt="" />
            <span>${currentLevel.label}</span>
          </button>
        ` : ''}
      </div>

      <nav class="header-right" aria-label="Navigation principale">
        <button type="button" class="nav-link-btn" data-nav="progress" ${route.name === 'progress' ? 'aria-current="page"' : ''}>
          <img src="${APP_CONFIG.navIcons.progression}" alt="" />
          <span>Ma progression</span>
        </button>
        <button type="button" class="nav-link-btn" data-nav="parent" ${route.name === 'parent' ? 'aria-current="page"' : ''}>
          <img src="${APP_CONFIG.navIcons.objectifs}" alt="" />
          <span>Espace parent</span>
        </button>
        <button type="button" class="nav-link-btn" data-nav="settings" ${route.name === 'settings' ? 'aria-current="page"' : ''}>
          <img src="${APP_CONFIG.navIcons.parametres}" alt="" />
          <span>Paramètres</span>
        </button>
        <button type="button" class="btn btn-sm btn-lavender" id="btn-open-profiles" aria-label="Changer de profil local (${escapeHtml(profile.name)})">
          👤 ${escapeHtml(profile.name)}
        </button>
      </nav>
    </div>
  `;

  headerEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-nav');
      if (target === 'home') navigate('#/');
      else if (target === 'progress') navigate('#/progression');
      else if (target === 'parent') navigate('#/parent');
      else if (target === 'settings') navigate('#/parametres');
      else if (target.startsWith('level:')) navigate(`#/niveau/${target.split(':')[1]}`);
    });
  });

  headerEl.querySelector('#btn-open-profiles')?.addEventListener('click', () => {
    openProfileSwitcherModal(state, onProfileChange);
  });

  // Sur la page d'accueil, garder le header propre et léger
  headerEl.dataset.home = isHome ? 'true' : 'false';
}

export function openProfileSwitcherModal(state, onProfileChange) {
  const active = getActiveProfile(state);

  const listHtml = state.profiles.map((p) => {
    const isCurrent = p.id === active.id;
    return `
      <div class="switch-row">
        <div>
          <strong>${escapeHtml(p.name)}</strong>
          ${isCurrent ? '<span class="status-pill status-pill--maitrise" style="margin-left:8px;">Actif</span>' : ''}
          <div style="font-size:var(--text-xs);opacity:0.78;">${p.totalPoints || 0} points</div>
        </div>
        <div style="display:flex;gap:8px;">
          ${!isCurrent ? `<button type="button" class="btn btn-sm btn-sky" data-switch-prof="${escapeHtml(p.id)}">Utiliser</button>` : ''}
          ${state.profiles.length > 1 ? `<button type="button" class="btn btn-sm btn-danger" data-delete-prof="${escapeHtml(p.id)}" aria-label="Supprimer le profil ${escapeHtml(p.name)}">Supprimer</button>` : ''}
        </div>
      </div>
    `;
  }).join('');

  openModal({
    title: 'Profils locaux (appareil partagé)',
    bodyHtml: `
      <p style="margin-top:0;font-size:var(--text-sm);">
        Chaque profil possède sa propre progression, ses favoris et ses badges sur cet appareil. Aucun compte ni donnée personnelle n’est envoyé en ligne.
      </p>
      <div style="margin-bottom:20px;">${listHtml}</div>
      <form id="form-new-profile" style="display:flex;gap:10px;flex-wrap:wrap;">
        <label for="new-profile-name" class="sr-only">Pseudonyme du nouveau profil</label>
        <input id="new-profile-name" class="input-field" type="text" maxlength="32" placeholder="Nouveau pseudonyme (ex. Léo, Maya…)" style="flex:1;min-width:200px;" required />
        <button type="submit" class="btn btn-primary">Ajouter</button>
      </form>
    `,
    footerHtml: `<button type="button" class="btn" data-modal-close>Fermer</button>`,
    onMount: (dialog) => {
      dialog.querySelectorAll('[data-switch-prof]').forEach((btn) => {
        btn.addEventListener('click', () => {
          switchProfile(state, btn.getAttribute('data-switch-prof'));
          closeModal();
          onProfileChange();
        });
      });
      dialog.querySelectorAll('[data-delete-prof]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-delete-prof');
          const prof = state.profiles.find((p) => p.id === id);
          if (prof && confirm(`Supprimer définitivement le profil local « ${prof.name} » et sa progression ?`)) {
            deleteProfile(state, id);
            closeModal();
            onProfileChange();
          }
        });
      });
      dialog.querySelector('#form-new-profile')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = dialog.querySelector('#new-profile-name');
        const val = input.value.trim();
        if (!val) return;
        addProfile(state, val);
        closeModal();
        onProfileChange();
      });
    }
  });
}

export function renderFooter(footerEl, navigate) {
  footerEl.innerHTML = `
    <div class="footer-inner">
      <p class="footer-note">
        <strong>Mots à croquer</strong> — Épellation — The École · Édition <strong>${APP_CONFIG.edition}</strong> · 800 mots officiels (CP à 4e) · Sans publicité ni traceur.
      </p>
      <div class="footer-links">
        <button type="button" class="btn btn-sm btn-ghost" data-foot-nav="progress">Ma progression</button>
        <button type="button" class="btn btn-sm btn-ghost" data-foot-nav="parent">Espace parent</button>
        <button type="button" class="btn btn-sm btn-ghost" data-foot-nav="settings">Paramètres & sauvegarde</button>
      </div>
    </div>
  `;
  footerEl.querySelectorAll('[data-foot-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.getAttribute('data-foot-nav');
      if (t === 'progress') navigate('#/progression');
      if (t === 'parent') navigate('#/parent');
      if (t === 'settings') navigate('#/parametres');
    });
  });
}
