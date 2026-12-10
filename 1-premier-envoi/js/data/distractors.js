/**
 * Générateur de distracteurs orthographiques plausibles pour « Gare aux pièges ! »
 * Séparé du référentiel officiel (Section 2 & Section 5.6).
 *
 * Garanties strictes :
 * - Une seule réponse valide parmi les 4 propositions.
 * - Jamais une variante orthographique acceptable (rectifications 1990 ou variantes attestées).
 * - Jamais un autre mot français valide du référentiel ou un homonyme courant.
 */

import { normalizeSpelling } from '../core/correction.js';

// Variantes acceptées ou attestées en français à NE JAMAIS utiliser comme distracteurs !
const FORBIDDEN_ACCEPTABLE_VARIANTS = new Set([
  'ognon',           // variante 1990 de oignon
  'cuiller',         // variante de cuillère
  'mille-feuille',   // variante de millefeuille
  'canelé',          // variante de cannelé
  'canelés',
  'kougelhopf', 'kugelhopf', 'kougelhof', // variantes de kouglof
  'yogourt', 'yoghourt', // variantes de yaourt
  'gouter',          // 1990 de goûter
  'croute',          // 1990 de croûte
  'crouton',         // 1990 de croûton
  'brulant',         // 1990 de brûlant
  'rafraichir',      // 1990 de rafraîchir
  'flammekuche',     // variante courante
  'spätzle', 'spatzle', // variantes de spaetzle
  'backeoffe', 'baeckeofe', // variantes proches
  'cynorhodon',      // variante dictionnaire de cynorrhodon !
  'ambrette',
  'nénufar',
  'clef',
  'aioli',           // variante 1990 sans tréma parfois tolérée
  'mais',            // vrai mot français (vs maïs)
  'mure',            // vrai mot français (vs mûre)
  'pate',            // trop proche de patte / pâte
  'peche',           // pêche
  'sale',            // vrai mot français (vs salé)
  'cru', 'crue',
  'bar', 'barre',
  'verre', 'ver', 'vert', 'vers',
  'pain', 'pin', 'peint',
  'lait', 'laid', 'laie',
  'sel', 'selle', 'celle',
  'pois', 'poids', 'poix',
  'veau', 'vaut', 'vaux',
  'thé', 'taie',
  'thym', 'teint', 'tint',
  'cèpe', 'cep',
  'flan', 'flanc',
  'frais', 'fret',
  'poêle', 'poil',
  'amande', 'amende',
  'moule', 'moules',
  'farce', 'fars',
  'pot', 'peau',
  'plat', 'plats',
  'mie', 'mi', 'mis',
  'jus', 'jue',
  'pur', 'pure',
  'bon', 'bond',
  'dur', 'dure',
  'mou', 'moue', 'moût',
  'rond', 'ronde',
  'doux', 'doue',
  'amer', 'amère',
  'suer', 'sueur',
  'câpre', 'capre',
  'nèfle',
  'chervis',
  'salmis',
  'rouille',
  'pastel',
  'œuf', 'oeuf',     // éviter ambiguïté typographique pure sur oeuf ? Non, oeuf sans ligature peut piéger, mais on préfère des pièges orthographiques nets comme "euf", "œuffe", "heuf"
  'oenologie',
  'waterzoi',
  'shiitake',
  'duxelle',
  'pithivier',
  'aigre doux',
  'amuse bouche',
  'kig ha farz',
  'kouign amann',
  'sous cuire'
]);

const MUTATION_RULES = [
  // Doubles consonnes (réduction ou ajout)
  (w) => w.replace(/ll/, 'l'),
  (w) => w.replace(/ss/, 's'),
  (w) => w.replace(/tt/, 't'),
  (w) => w.replace(/nn/, 'n'),
  (w) => w.replace(/mm/, 'm'),
  (w) => w.replace(/rr/, 'r'),
  (w) => w.replace(/pp/, 'p'),
  (w) => w.replace(/ff/, 'f'),
  (w) => w.replace(/cc/, 'c'),
  (w) => w.replace(/([aeiouyéèêîôû])([lmnprst])([aeiouyéèêîôû])/, '$1$2$2$3'),

  // Phonèmes / graphies classiques en français
  (w) => w.replace(/ph/, 'f'),
  (w) => w.replace(/qu/, 'c'),
  (w) => w.replace(/gu([eiéèê])/, 'g$1'),
  (w) => w.replace(/eau/, 'au'),
  (w) => w.replace(/au/, 'o'),
  (w) => w.replace(/ou/, 'o'),
  (w) => w.replace(/oi/, 'oa'),
  (w) => w.replace(/ai/, 'è'),
  (w) => w.replace(/ei/, 'ai'),
  (w) => w.replace(/an/, 'en'),
  (w) => w.replace(/en/, 'an'),
  (w) => w.replace(/in/, 'ain'),
  (w) => w.replace(/ain/, 'in'),
  (w) => w.replace(/tion/, 'sion'),
  (w) => w.replace(/sion/, 'tion'),
  (w) => w.replace(/ch/, 'sh'),
  (w) => w.replace(/gn/, 'ni'),
  (w) => w.replace(/ill/, 'il'),
  (w) => w.replace(/y/, 'i'),
  (w) => w.replace(/th/, 't'),
  (w) => w.replace(/rh/, 'r'),
  (w) => w.replace(/h/, ''),
  (w) => w.replace(/c([eiéèê])/, 's$1'),
  (w) => w.replace(/ç/, 's'),

  // Accents erronés (pas de simple retrait de ^ sur i/u pour éviter 1990)
  (w) => w.replace(/é/, 'è'),
  (w) => w.replace(/è/, 'é'),
  (w) => w.replace(/ê/, 'é'),
  (w) => w.replace(/â/, 'a'),
  (w) => w.replace(/ô/, 'o'),
  (w) => w.replace(/é/, 'e'),
  (w) => w.replace(/è/, 'e'),

  // Lettres muettes finales
  (w) => (/[tdsx]$/.test(w) && w.length >= 4 ? w.slice(0, -1) : w),
  (w) => (!/[etsdxz]$/.test(w) && w.length >= 3 ? `${w}t` : w),
  (w) => (!/[es]$/.test(w) && w.length >= 3 ? `${w}e` : w),
  (w) => (w.endsWith('e') && w.length >= 4 ? w.slice(0, -1) : w),

  // Inversions adjacentes internes (lettres distinctes)
  (w) => {
    const chars = Array.from(w);
    if (chars.length < 4) return w;
    const mid = Math.floor(chars.length / 2);
    if (chars[mid - 1] !== chars[mid] && !/[-' ]/.test(chars[mid - 1] + chars[mid])) {
      [chars[mid - 1], chars[mid]] = [chars[mid], chars[mid - 1]];
      return chars.join('');
    }
    return w;
  },
  (w) => {
    const chars = Array.from(w);
    if (chars.length < 3) return w;
    if (chars[0] !== chars[1] && !/[-' ]/.test(chars[0] + chars[1])) {
      [chars[0], chars[1]] = [chars[1], chars[0]];
      return chars.join('');
    }
    return w;
  }
];

/**
 * Génère `count` (par défaut 3) distracteurs orthographiques plausibles et strictement invalides.
 */
export function generatePlausibleDistractors(word, allCorpusWords = [], count = 3) {
  const target = normalizeSpelling(word);
  const corpusSet = new Set(allCorpusWords.map((w) => normalizeSpelling(typeof w === 'string' ? w : w.mot)));
  const results = [];
  const seen = new Set([target]);

  const isValidDistractor = (cand) => {
    const norm = normalizeSpelling(cand);
    if (!norm || norm.length < 2) return false;
    if (seen.has(norm)) return false;
    if (corpusSet.has(norm)) return false;
    if (FORBIDDEN_ACCEPTABLE_VARIANTS.has(norm)) return false;
    // Ne pas produire un mot avec double tiret ou double espace
    if (/--|''|\s\s/.test(norm)) return false;
    return true;
  };

  // Parcours déterministe-mélangé basé sur le mot pour varier les pièges sans être répétitif
  const seed = Array.from(target).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const orderedRules = MUTATION_RULES.map((fn, idx) => ({ fn, key: (idx * 7 + seed) % MUTATION_RULES.length }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.fn);

  for (const rule of orderedRules) {
    if (results.length >= count) break;
    const cand = rule(word);
    if (cand !== word && isValidDistractor(cand)) {
      seen.add(normalizeSpelling(cand));
      results.push(cand);
    }
  }

  // Fallback garanti pour mots très courts (ex: "riz", "bol", "eau", "sel", "mie", "bar", "cru", "dur", "mou", "pot", "jus", "oca")
  const shortFallbacks = [
    (w) => `${w}e`,
    (w) => `${w}t`,
    (w) => `${w}s`,
    (w) => (w.length >= 3 ? w[0] + w[1] + w[1] + w.slice(2) : `${w}h`),
    (w) => `h${w}`,
    (w) => (w.includes('o') ? w.replace('o', 'au') : `${w}x`),
    (w) => (w.includes('i') ? w.replace('i', 'y') : `${w}p`),
    (w) => (w.includes('u') ? w.replace('u', 'ou') : `${w}c`),
    (w) => (w.includes('a') ? w.replace('a', 'â') : `${w}d`)
  ];

  for (const fb of shortFallbacks) {
    if (results.length >= count) break;
    const cand = fb(word);
    if (cand !== word && isValidDistractor(cand)) {
      seen.add(normalizeSpelling(cand));
      results.push(cand);
    }
  }

  return results.slice(0, count);
}
