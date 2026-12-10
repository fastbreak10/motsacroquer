# Mots à croquer — Épellation — The École (2026-2027)

Application web éducative, accessible (WCAG 2.2 AA), responsive et installable hors ligne (PWA) pour préparer le concours d'épellation sur le thème de la **cuisine et de l'alimentation**, du **CP à la 4e** (**800 mots officiels** répartis en 8 niveaux × 4 paliers de 25 mots).

## Fonctionnalités principales

- **Accès direct sans compte** : choix de la classe (`CP` à `4e`), sélection simultanée des 4 paliers (`1–25`, `26–50`, `51–75`, `76–100`) et démarrage en 3 étapes maximum.
- **10 activités pédagogiques** :
  1. *Le menu des mots* (fiches officielles, filtres, favoris, listes personnalisées, audio, épellation et cartes mémoire)
  2. *La dictée du chef* (écoute, clavier français, correction NFC exacte, réécriture et réintroduction différée)
  3. *La salade de lettres* (clic et glisser-déposer)
  4. *L'ingrédient manquant* (choix guidés CP–CE1, saisie autonome dès CE2)
  5. *Le mot mystère* (retrouver le mot depuis sa définition officielle)
  6. *Gare aux pièges !* (distracteurs plausibles filtrés contre toute variante acceptable)
  7. *La brigade des mots* (nature grammaticale, suivi séparé de l'orthographe)
  8. *Réviser mes erreurs* (épreuves variées sur les mots fragiles)
  9. *Le Grand Spelling Bee* (mode écrit concours strict + mode oral avec jury humain)
  10. *À vos lettres !* (clavier guidé ou complet avec noms français des lettres, accents, ligatures et signes)
- **Espace parent** : interrogation orale dédiée avec écran masquable, épellation officielle lettre par lettre et intégration directe au profil élève.
- **Progression & confidentialité** : maîtrise sur 3 sessions distinctes (≥ 7 jours), répétition espacée (`J+1 / 3 / 7 / 14 / 30`), 6 badges par niveau, profils locaux isolés, export/import JSON versionné, zéro traceur et zéro publicité.

## Déploiement sur GitHub Pages

1. Déposer tous les fichiers de ce dossier à la racine d'un dépôt GitHub.
2. Aller dans **Settings → Pages**.
3. Dans **Build and deployment → Source**, choisir **Deploy from a branch**.
4. Sélectionner la branche `main` et le dossier `/ (root)`, puis cliquer sur **Save**.
5. Après 1 à 2 minutes, l'application est accessible en HTTPS à l'adresse `https://<votre-identifiant>.github.io/<nom-du-depot>/` (avec mode hors ligne PWA activé automatiquement).

## Lancer en local (macOS sans Node.js)

```bash
ruby scripts/serve.rb 8080
```

Puis ouvrir `http://127.0.0.1:8080/` (et `http://127.0.0.1:8080/tests/tests.html` pour exécuter les 12 tests automatisés).

Voir [docs/DEPLOIEMENT_ET_MISE_A_JOUR.md](docs/DEPLOIEMENT_ET_MISE_A_JOUR.md) pour la mise à jour annuelle du référentiel et le guide de pilote scolaire.
