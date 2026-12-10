/**
 * Suite de tests unitaires et d'intégration complète (Section 15)
 * Vérifie : 800 mots, NFC, apostrophes, ligatures, traits d'union, distracteurs sur 800 mots,
 * épellation française, salade, lacunes, maîtrise 3 sessions/J+7, anti-farming, badges,
 * séparation grammaire, profils isolés, export/import invalide, sélections vides.
 */

import { APP_CONFIG } from '../js/config/appConfig.js';
import { loadAllWords, filterWordsByPaliers } from '../js/data/wordRepository.js';
import { generatePlausibleDistractors } from '../js/data/distractors.js';
import { evaluateSpelling, normalizeSpelling } from '../js/core/correction.js';
import { getFrenchCharName, decomposeWordForSpelling } from '../js/audio/frenchSpelling.js';
import { applyPronunciationOverrides, selectBestFrenchFemaleVoice, speechEngine } from '../js/audio/speechEngine.js';
import { computeNextReview, scheduleDeferredReintroduction, DAY_MS } from '../js/core/spacedRepetition.js';
import { recordAttempt, computeWordStatus, WORD_STATUS, getLevelStats } from '../js/core/progression.js';
import { createInitialState, addProfile, switchProfile, buildExportPayload, validateImportData } from '../js/core/storage.js';
import { selectWordsForMode } from '../js/core/sessionManager.js';
import { scrambleWordChars } from '../js/activities/saladeActivity.js';
import { buildGapChallenge } from '../js/activities/ingredientActivity.js';

const results = [];

async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (err) {
    results.push({ name, ok: false, error: err?.message || String(err) });
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion échouée');
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg || 'Égalité attendue'} : obtenu ${JSON.stringify(actual)}, attendu ${JSON.stringify(expected)}`);
  }
}

async function runAll() {
  const allWords = await loadAllWords();

  await test('Référentiel : exactement 800 mots, 8 niveaux × 100, 4 paliers × 25, IDs uniques', () => {
    assertEqual(allWords.length, 800, 'Nombre total de mots');
    const ids = new Set(allWords.map((w) => w.id));
    assertEqual(ids.size, 800, 'Identifiants uniques');
    for (const lvl of APP_CONFIG.levels) {
      const lw = allWords.filter((w) => w.levelSlug === lvl.slug);
      assertEqual(lw.length, 100, `Niveau ${lvl.slug}`);
      for (let p = 1; p <= 4; p++) {
        assertEqual(lw.filter((w) => w.palier === p).length, 25, `${lvl.slug} palier ${p}`);
      }
    }
  });

  await test('Correction : NFC décomposé, espaces périphériques, casse et apostrophe droite/typographique', () => {
    const nfd = 'cre\u0300me'; // crème en NFD
    assert(evaluateSpelling(`  ${nfd}  `, 'crème').isExact, 'NFD + espaces périphériques');
    assert(evaluateSpelling('CRÈME', 'crème').isExact, 'Casse ignorée par défaut');
    assert(evaluateSpelling("m’hanncha", "m'hanncha").isExact, 'Apostrophe typographique équivalente');
    assert(evaluateSpelling("m'hanncha", "m'hanncha").isExact, 'Apostrophe droite exacte');
  });

  await test('Correction : accents, ligatures (œ), traits d’union et doubles consonnes stricts', () => {
    const acc = evaluateSpelling('sale', 'salé');
    assert(!acc.isExact, 'Accent obligatoire');
    assert(acc.errorTypes.includes('accent'), 'Diagnostic accent attendu');

    const lig = evaluateSpelling('oeuf', 'œuf');
    assert(!lig.isExact, 'Ligature œ obligatoire');
    assert(lig.errorTypes.includes('ligature'), 'Diagnostic ligature attendu');

    const hyp = evaluateSpelling('kig ha farz', 'kig-ha-farz');
    assert(!hyp.isExact, 'Traits d’union obligatoires');
    assert(hyp.errorTypes.includes('trait_union_ou_apostrophe'), 'Diagnostic trait d’union attendu');

    const dbl = evaluateSpelling('pome', 'pomme');
    assert(!dbl.isExact, 'Double consonne obligatoire');
    assert(dbl.errorTypes.includes('double_consonne'), 'Diagnostic double consonne attendu');

    const inv = evaluateSpelling('fromgae', 'fromage');
    assert(!inv.isExact, 'Inversion détectée');
    assert(inv.errorTypes.includes('inversion'), 'Diagnostic inversion attendu');
  });

  await test('Épellation française : noms des accents, ligature œ, cédille, tréma, apostrophe et trait d’union', () => {
    assertEqual(getFrenchCharName('é'), 'e accent aigu');
    assertEqual(getFrenchCharName('è'), 'e accent grave');
    assertEqual(getFrenchCharName('ê'), 'e accent circonflexe');
    assertEqual(getFrenchCharName('ç'), 'c cédille');
    assertEqual(getFrenchCharName('ï'), 'i tréma');
    assertEqual(getFrenchCharName('œ'), 'e dans l’o (œ)');
    assertEqual(getFrenchCharName("'"), 'apostrophe');
    assertEqual(getFrenchCharName('-'), 'trait d’union');
    assertEqual(getFrenchCharName(' '), 'espace');
    const parts = decomposeWordForSpelling('kig-ha-farz');
    assertEqual(parts.length, 11);
    assertEqual(parts[3].displayName, 'trait d’union');
  });

  await test('Synthèse vocale : voix féminine naturelle prioritaire, libellé Camille (FR) et prononciation kig-ha-farz', () => {
    assertEqual(applyPronunciationOverrides('kig-ha-farz'), 'kique a farz', 'Prononciation KICK pour kig-ha-farz');
    assertEqual(applyPronunciationOverrides('Kig-ha-farz.'), 'kique a farz.', 'Insensible à la casse avec ponctuation');
    assertEqual(applyPronunciationOverrides('bouillabaisse'), 'bouillabaisse', 'Autres mots intacts');

    const macVoices = [
      { name: 'Thomas', lang: 'fr-FR', localService: true },
      { name: 'Jacques', lang: 'fr-FR', localService: true },
      { name: 'Shelley (Français (France))', lang: 'fr-FR', localService: true },
      { name: 'Amélie', lang: 'fr-CA', localService: true }
    ];
    assertEqual(selectBestFrenchFemaleVoice(macVoices).name, 'Amélie', 'Choisit Amélie (féminine naturelle) plutôt que Thomas/Shelley');

    const chromeVoices = [
      ...macVoices,
      { name: 'Google français', lang: 'fr-FR', localService: false }
    ];
    assertEqual(selectBestFrenchFemaleVoice(chromeVoices).name, 'Google français', 'Choisit Google français en priorité sur Chrome');

    if (speechEngine.supported) {
      assertEqual(speechEngine.getStatus().voiceName, 'Camille (FR)', 'Libellé Camille (FR) affiché');
    }
  });

  await test('Gare aux pièges : 3 distracteurs plausibles et uniques pour chacun des 800 mots sans collision', () => {
    const corpusSet = new Set(allWords.map((w) => normalizeSpelling(w.mot)));
    for (const w of allWords) {
      const dist = generatePlausibleDistractors(w.mot, allWords, 3);
      assertEqual(dist.length, 3, `Nombre de distracteurs pour ${w.mot}`);
      const uniq = new Set(dist.map((d) => normalizeSpelling(d)));
      assertEqual(uniq.size, 3, `Unicité distracteurs pour ${w.mot}`);
      for (const d of dist) {
        const nd = normalizeSpelling(d);
        assert(nd !== normalizeSpelling(w.mot), `Distracteur identique au mot ${w.mot}`);
        assert(!corpusSet.has(nd), `Distracteur "${d}" collisionne avec un mot du corpus pour ${w.mot}`);
      }
    }
  });

  await test('Salade de lettres : permutation garantie différente et lettres répétées gérées', () => {
    const tiles = scrambleWordChars('pomme');
    assertEqual(tiles.length, 5);
    assert(tiles.map((t) => t.char).join('') !== 'pomme', 'Doit être mélangé');
    assertEqual(tiles.filter((t) => t.char === 'm').length, 2, 'Deux m conservés');
  });

  await test('Ingrédient manquant : lacunes valides pour mots courts et composés', () => {
    for (const sample of ['riz', 'œuf', 'kig-ha-farz', "m'hanncha", 'bouillabaisse']) {
      const ch = buildGapChallenge(sample, 'cycle3');
      assertEqual(`${ch.prefix}${ch.missing}${ch.suffix}`, sample, `Reconstruction ${sample}`);
      assert(ch.missing.length >= 1, `Lacune non vide pour ${sample}`);
      assert(ch.choices.includes(ch.missing), `Choix contient la bonne réponse pour ${sample}`);
    }
  });

  await test('Maîtrise : consultation, QCM et copie ne comptent pas ; 3 sessions distinctes ≥ 7 jours requises', () => {
    const st = createInitialState();
    const prof = st.profiles[0];
    const t0 = 1700000000000;

    // 1. Consultation -> reste à découvrir
    recordAttempt(prof, { wordId: '2026-2027-cp-001', levelSlug: 'cp', activity: 'menu', skillType: 'consultation', outcome: 'consulted', sessionId: 's0' }, t0);
    assertEqual(computeWordStatus(prof.editions[APP_CONFIG.edition].levels.cp.words['2026-2027-cp-001']), WORD_STATUS.A_DECOUVRIR);

    // 2. QCM / Reconnaissance -> ne compte pas pour maîtrise
    recordAttempt(prof, { wordId: '2026-2027-cp-001', levelSlug: 'cp', activity: 'pieges', skillType: 'recognition', outcome: 'aided_success', sessionId: 's1', aided: true, countsForMastery: false }, t0);
    assertEqual(computeWordStatus(prof.editions[APP_CONFIG.edition].levels.cp.words['2026-2027-cp-001']), WORD_STATUS.A_DECOUVRIR);

    // 3. Session 1 autonome -> en cours
    recordAttempt(prof, { wordId: '2026-2027-cp-001', levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: 'sA', countsForMastery: true }, t0);
    assertEqual(computeWordStatus(prof.editions[APP_CONFIG.edition].levels.cp.words['2026-2027-cp-001']), WORD_STATUS.EN_COURS);

    // 4. Session 2 et 3 à J+2 (écart < 7 jours) -> toujours en cours !
    recordAttempt(prof, { wordId: '2026-2027-cp-001', levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: 'sB', countsForMastery: true }, t0 + 1 * DAY_MS);
    recordAttempt(prof, { wordId: '2026-2027-cp-001', levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: 'sC', countsForMastery: true }, t0 + 2 * DAY_MS);
    assertEqual(computeWordStatus(prof.editions[APP_CONFIG.edition].levels.cp.words['2026-2027-cp-001']), WORD_STATUS.EN_COURS, 'Moins de 7 jours ne suffit pas');

    // 5. Session distincte à J+7 -> MAITRISE !
    recordAttempt(prof, { wordId: '2026-2027-cp-001', levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: 'sD', countsForMastery: true }, t0 + 7 * DAY_MS);
    assertEqual(computeWordStatus(prof.editions[APP_CONFIG.edition].levels.cp.words['2026-2027-cp-001']), WORD_STATUS.MAITRISE, '3 sessions distinctes sur >= 7 jours = maîtrisé');

    // 6. Erreur ultérieure -> passe à retravailler
    recordAttempt(prof, { wordId: '2026-2027-cp-001', levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'error', sessionId: 'sE', countsForMastery: true }, t0 + 8 * DAY_MS);
    assertEqual(computeWordStatus(prof.editions[APP_CONFIG.edition].levels.cp.words['2026-2027-cp-001']), WORD_STATUS.A_RETRAVAILLER);
  });

  await test('Grammaire séparée, anti-farming points et conservation des badges acquis', () => {
    const st = createInitialState();
    const prof = st.profiles[0];
    const t0 = 1700000000000;

    // Grammaire n'altère pas le statut orthographique
    recordAttempt(prof, { wordId: '2026-2027-cp-002', levelSlug: 'cp', activity: 'brigade', skillType: 'grammar', outcome: 'autonomous_success', sessionId: 'g1' }, t0);
    assertEqual(prof.editions[APP_CONFIG.edition].levels.cp.grammarStats.correct, 1);
    assertEqual(computeWordStatus(prof.editions[APP_CONFIG.edition].levels.cp.words['2026-2027-cp-002']), WORD_STATUS.A_DECOUVRIR);

    // Anti-farming : même mot réussi 1 minute après -> 0 point supplémentaire
    const r1 = recordAttempt(prof, { wordId: '2026-2027-cp-003', levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: 'p1', countsForMastery: true }, t0);
    const r2 = recordAttempt(prof, { wordId: '2026-2027-cp-003', levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: 'p2', countsForMastery: true }, t0 + 60_000);
    assertEqual(r1.pointsAwarded, 10);
    assertEqual(r2.pointsAwarded, 0, 'Anti-farming actif pendant 10 min');

    // Déblocage badge Apprenti à 5 mots maîtrisés
    for (let i = 10; i < 15; i++) {
      const wid = `2026-2027-cp-0${i}`;
      recordAttempt(prof, { wordId: wid, levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: `b1_${i}`, countsForMastery: true }, t0);
      recordAttempt(prof, { wordId: wid, levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: `b2_${i}`, countsForMastery: true }, t0 + 2 * DAY_MS);
      recordAttempt(prof, { wordId: wid, levelSlug: 'cp', activity: 'dictee', skillType: 'spelling_autonomous', outcome: 'autonomous_success', sessionId: `b3_${i}`, countsForMastery: true }, t0 + 8 * DAY_MS);
    }
    const cpWords = allWords.filter((w) => w.levelSlug === 'cp');
    const stats = getLevelStats(prof, 'cp', cpWords, t0 + 9 * DAY_MS);
    assert(stats.badgesUnlocked.includes('apprenti'), 'Badge Apprenti débloqué à 5 mots maîtrisés');
  });

  await test('Répétition espacée J+1/3/7/14/30 et réintroduction différée dans la session', () => {
    const t0 = 1700000000000;
    assertEqual(computeNextReview(0, 'autonomous_success', t0).intervalDays, 1);
    assertEqual(computeNextReview(1, 'autonomous_success', t0).intervalDays, 3);
    assertEqual(computeNextReview(2, 'autonomous_success', t0).intervalDays, 7);
    assertEqual(computeNextReview(3, 'autonomous_success', t0).intervalDays, 14);
    assertEqual(computeNextReview(4, 'autonomous_success', t0).intervalDays, 30);
    assertEqual(computeNextReview(3, 'error', t0).stage, 0);

    const fakeQ = [1, 2, 3, 4, 5].map((n) => ({ word: { id: `w${n}` }, isReintroduction: false }));
    const updated = scheduleDeferredReintroduction(fakeQ, 0, fakeQ[0], 3);
    assertEqual(updated.length, 6);
    assertEqual(updated[4].word.id, 'w1', 'Réintroduction après 3 autres mots');
  });

  await test('Séparation des profils, sélections vides et validation export/import JSON', () => {
    const st = createInitialState();
    const p1 = st.profiles[0];
    const p2 = addProfile(st, 'Camille');
    assert(p1.id !== p2.id);
    switchProfile(st, p1.id);
    assertEqual(st.activeProfileId, p1.id);

    // Export/import valide
    const payload = buildExportPayload(st);
    const okVal = validateImportData(payload);
    assert(okVal.valid && okVal.preview.profileCount === 2, 'Export valide reconnu');

    // Imports invalides rejetés
    assert(!validateImportData({ app: 'autre', schemaVersion: 1, profiles: [] }).valid, 'App invalide rejetée');
    assert(!validateImportData({ app: 'mots-a-croquer', schemaVersion: 99, profiles: [p1] }).valid, 'Version future rejetée');
    assert(!validateImportData(null).valid, 'Null rejeté');

    // Sélections vides expliquées
    const cpWords = allWords.filter((w) => w.levelSlug === 'cp');
    const emptyPalier = filterWordsByPaliers(cpWords, []);
    assertEqual(emptyPalier.length, 0);
    const sel = selectWordsForMode({ mode: 'standard', poolWords: emptyPalier, allLevelWords: cpWords, profile: p1, levelSlug: 'cp' });
    assert(sel.words.length === 0 && Boolean(sel.fallbackNotice), 'Message explicite sur sélection vide');
  });

  // Render results
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  const sumEl = document.getElementById('test-summary');
  sumEl.className = `summary ${failed === 0 ? 'pass' : 'fail'}`;
  sumEl.textContent = failed === 0
    ? `✓ ${passed} / ${results.length} tests réussis (0 échec)`
    : `✕ ${failed} échec(s) sur ${results.length} tests`;

  document.getElementById('test-results').innerHTML = results.map((r) => `
    <div class="test-row">
      <div>
        <strong>${r.name}</strong>
        ${r.error ? `<div style="color:#C42028;font-size:0.88rem;margin-top:4px;">${r.error}</div>` : ''}
      </div>
      <span class="${r.ok ? 'badge-ok' : 'badge-ko'}">${r.ok ? 'PASS' : 'FAIL'}</span>
    </div>
  `).join('');

  window.__TEST_RESULTS__ = { total: results.length, passed, failed, results };
}

runAll();
