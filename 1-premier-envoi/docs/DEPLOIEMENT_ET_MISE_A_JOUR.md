# Guide de déploiement, d'utilisation hors ligne et de mise à jour
## Mots à croquer — Épellation — The École (Édition 2026-2027)

---

### 1. Structure du projet

L'application est conçue en **HTML5 / CSS3 / JavaScript ES Modules natif** (sans étape de compilation ni serveur backend requis).

- `index.html`, `manifest.webmanifest`, `sw.js` : socle web et PWA hors ligne.
- `assets/` : logo officiel + 38 icônes PNG originales conservées avec leurs noms exacts.
- `planches-originales/` : planches sources archivées pour contrôle qualité.
- `data/2026-2027/` : les **8 fichiers JSON officiels** (`cp.json` à `4e.json`, 800 mots exacts), `edition.json` et `pronunciation-audit.json` (métadonnées séparées).
- `styles/` : `tokens.css` (palette officielle), `base.css`, `components.css`, `activities.css`.
- `js/config/appConfig.js` : configuration centralisée (édition, palette, seuils de maîtrise, points, badges, règlement du concours).
- `js/audio/` : moteur Web Speech API français (`speechEngine.js`), noms français des lettres/accents/signes (`frenchSpelling.js`), effets sonores facultatifs (`soundEffects.js`).
- `js/core/` : correction NFC (`correction.js`), répétition espacée (`spacedRepetition.js`), progression/badges (`progression.js`), stockage local & export/import (`storage.js`), sessions (`sessionManager.js`).
- `js/activities/` : les **10 activités complètes**.
- `js/pages/` : accueil, niveau/paliers, orchestrateur d'activités, tableau de bord *Ma progression*, *Espace parent*, *Paramètres*.
- `scripts/` : `import_referentiel.js` (extraction PDFKit) et `verify_referentiel.rb` (contrôle mot-à-mot contre le PDF + contrôle des 39 PNG).
- `tests/` : `tests.html` et `testSuite.js` (tests unitaires et d'intégration exécutables dans tout navigateur moderne).

---

### 2. Lancer localement sur Mac (sans installer Node.js)

Dans un terminal, depuis le dossier du projet :

```bash
ruby scripts/serve.rb 8080
```

Puis ouvrir dans Chrome ou Safari :
- Application : `http://localhost:8080/`
- Tests automatisés : `http://localhost:8080/tests/tests.html`

---

### 3. Déploiement statique (Chromebooks, iPads, ordinateurs)

Tout hébergeur statique HTTPS suffit (aucun serveur ni base de données externe) :
- **GitHub Pages** : pousser le contenu du dossier sur une branche `main` ou `gh-pages` et activer GitHub Pages.
- **Netlify / Cloudflare Pages / Vercel** : déposer directement le dossier (build command : aucune ; publish directory : `.`).
- **Intranet scolaire** : copier le dossier sur le serveur web de l'école (HTTPS recommandé pour activer la PWA hors ligne).

**Mode hors ligne (PWA)** :
- Après un premier chargement en HTTPS (ou `localhost`), le Service Worker `sw.js` met en cache l'application, les 800 mots et les 39 illustrations.
- Sur Chromebook Chrome : cliquer sur l'icône « Installer » dans la barre d'adresse pour l'épingler sur l'étagère.
- La synthèse vocale dépend des voix françaises installées sur l'appareil (Chromebook : *Paramètres → Accessibilité → Synthèse vocale → Français*).

---

### 4. Mettre à jour le référentiel lors d'une nouvelle édition

1. Déposer le nouveau PDF dans `source-docs/referentiel-officiel.pdf` (sans modifier le référentiel `2026-2027` existant).
2. Mettre à jour `EDITION` dans `scripts/import_referentiel.js`, `scripts/verify_referentiel.rb`, `js/config/appConfig.js` et incrémenter `CACHE_NAME` dans `sw.js`.
3. Exécuter l'import et la vérification :
   ```bash
   osascript -l JavaScript scripts/import_referentiel.js
   ruby scripts/verify_referentiel.rb
   ```
4. Vérifier `data/<nouvelle-edition>/pronunciation-audit.json` et tester les emprunts culinaires dans *Paramètres → Audit de prononciation*.
5. Ouvrir `tests/tests.html` et confirmer 100 % de tests réussis avant mise en ligne.
6. Les progressions étant cloisonnées par identifiant d'édition (`profile.editions[edition]`), le passage à une nouvelle édition n'écrase jamais l'historique des éditions précédentes.

---

### 5. Checklist de pilote scolaire (Section 15)

- **CP–CE1** : vérifier la taille des cibles, l'écoute audio, les choix guidés (*Ingrédient manquant*, *Mot mystère*, *À vos lettres !*).
- **CE2–CM1** : tester *Salade de lettres* (clic + glisser-déposer) et la transition vers la saisie autonome avec clavier français.
- **CM2** : valider la clarté du diff orthographique et la réécriture + réintroduction différée dans *La dictée du chef*.
- **6e–4e** : vérifier le ton non infantilisant, les mots composés/ligatures (`kig-ha-farz`, `œnologie`, `m'hanncha`) et *Le Grand Spelling Bee* en mode concours strict.
- **Parents** : tester *Espace parent* (masquage de l'écran, épellation lettre par lettre, intégration des erreurs au profil élève).
- **Enseignants** : valider l'exactitude des 800 définitions, le rapport d'audit de prononciation et l'export/import JSON.
