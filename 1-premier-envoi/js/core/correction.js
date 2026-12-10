/**
 * Moteur de correction orthographique rigoureux (Section 8)
 * - Normalisation Unicode NFC
 * - Suppression des espaces périphériques uniquement (jamais les espaces internes)
 * - Équivalence apostrophe droite (') / typographique (’)
 * - Casse ignorée par défaut (configurable)
 * - Conservation stricte des accents, ligatures (œ, æ), traits d'union et formes officielles
 * - Diagnostic précis des écarts réels sans jamais inventer d'explication
 */

const DIACRITIC_BASE_MAP = {
  à: 'a', â: 'a', ä: 'a',
  é: 'e', è: 'e', ê: 'e', ë: 'e',
  î: 'i', ï: 'i',
  ô: 'o', ö: 'o',
  ù: 'u', û: 'u', ü: 'u',
  ÿ: 'y',
  ç: 'c'
};

const CONSONANTS = new Set(Array.from('bcdfghjklmnpqrstvwxzç'));

export function normalizeSpelling(str, { caseSensitive = false } = {}) {
  let out = String(str ?? '')
    .normalize('NFC')
    .trim()
    .replace(/’/g, "'");
  if (!caseSensitive) {
    out = out.toLowerCase();
  }
  return out;
}

function stripDiacriticSingle(ch) {
  return DIACRITIC_BASE_MAP[ch] || ch;
}

/**
 * Aligne l'entrée et la cible par programmation dynamique (Damerau-Levenshtein)
 * afin d'identifier les opérations exactes : ok, sub, ins, del, swap.
 */
function alignCharacters(inputChars, targetChars) {
  const m = inputChars.length;
  const n = targetChars.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = inputChars[i - 1] === targetChars[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,      // suppression dans l'entrée (= ajout en trop)
        dp[i][j - 1] + 1,      // insertion (= lettre manquante)
        dp[i - 1][j - 1] + cost // substitution ou identique
      );
      if (
        i > 1 && j > 1 &&
        inputChars[i - 1] === targetChars[j - 2] &&
        inputChars[i - 2] === targetChars[j - 1] &&
        inputChars[i - 1] !== targetChars[j - 1]
      ) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1); // inversion adjacente
      }
    }
  }

  const ops = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (
      i > 1 && j > 1 &&
      inputChars[i - 1] === targetChars[j - 2] &&
      inputChars[i - 2] === targetChars[j - 1] &&
      inputChars[i - 1] !== targetChars[j - 1] &&
      dp[i][j] === dp[i - 2][j - 2] + 1
    ) {
      ops.push({ type: 'swap', input: inputChars[i - 2] + inputChars[i - 1], target: targetChars[j - 2] + targetChars[j - 1] });
      i -= 2;
      j -= 2;
    } else if (i > 0 && j > 0 && inputChars[i - 1] === targetChars[j - 1] && dp[i][j] === dp[i - 1][j - 1]) {
      ops.push({ type: 'ok', input: inputChars[i - 1], target: targetChars[j - 1] });
      i--;
      j--;
    } else if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + 1) {
      ops.push({ type: 'sub', input: inputChars[i - 1], target: targetChars[j - 1] });
      i--;
      j--;
    } else if (j > 0 && dp[i][j] === dp[i][j - 1] + 1) {
      ops.push({ type: 'missing', input: '', target: targetChars[j - 1] });
      j--;
    } else {
      ops.push({ type: 'extra', input: inputChars[i - 1], target: '' });
      i--;
    }
  }

  ops.reverse();
  return ops;
}

const ERROR_LABELS = {
  accent: 'Accent, tréma ou cédille',
  ligature: 'Ligature (œ / æ)',
  double_consonne: 'Double consonne',
  inversion: 'Inversion de lettres',
  trait_union_ou_apostrophe: 'Trait d’union, apostrophe ou espace',
  lettre_manquante: 'Lettre manquante',
  lettre_en_trop: 'Lettre en trop',
  lettre_differente: 'Lettre différente'
};

/**
 * Compare la réponse de l'élève à la graphie officielle.
 */
export function evaluateSpelling(rawInput, officialTarget, options = {}) {
  const { caseSensitive = false, acceptedVariants = [] } = options;
  const normalizedInput = normalizeSpelling(rawInput, { caseSensitive });
  const normalizedTarget = normalizeSpelling(officialTarget, { caseSensitive });

  const normalizedVariants = acceptedVariants.map((v) => normalizeSpelling(v, { caseSensitive }));
  const isExact = normalizedInput === normalizedTarget || normalizedVariants.includes(normalizedInput);

  const inputChars = Array.from(normalizedInput);
  const targetChars = Array.from(normalizedTarget);

  if (isExact) {
    return {
      isExact: true,
      normalizedInput,
      normalizedTarget,
      ops: targetChars.map((ch) => ({ type: 'ok', input: ch, target: ch })),
      errorTypes: [],
      errorLabels: []
    };
  }

  const ops = alignCharacters(inputChars, targetChars);
  const detected = new Set();

  // Vérification spécifique ligature (ex: "oe" au lieu de "œ", "ae" au lieu de "æ")
  const ligatureFixedInput = normalizedInput.replace(/oe/g, 'œ').replace(/ae/g, 'æ');
  if (
    (normalizedTarget.includes('œ') || normalizedTarget.includes('æ')) &&
    ligatureFixedInput !== normalizedInput &&
    (ligatureFixedInput === normalizedTarget || normalizedInput.includes('oe') || normalizedInput.includes('ae'))
  ) {
    detected.add('ligature');
  }

  for (let idx = 0; idx < ops.length; idx++) {
    const op = ops[idx];
    if (op.type === 'ok') continue;

    if (op.type === 'swap') {
      detected.add('inversion');
      continue;
    }

    if (op.type === 'sub') {
      if (op.target === 'œ' || op.target === 'æ' || op.input === 'œ' || op.input === 'æ') {
        detected.add('ligature');
      } else if (stripDiacriticSingle(op.input) === stripDiacriticSingle(op.target)) {
        detected.add('accent');
      } else if (/[-' ]/.test(op.input) || /[-' ]/.test(op.target)) {
        detected.add('trait_union_ou_apostrophe');
      } else {
        detected.add('lettre_differente');
      }
      continue;
    }

    if (op.type === 'missing') {
      if (/[-' ]/.test(op.target)) {
        detected.add('trait_union_ou_apostrophe');
      } else {
        const prevTarget = idx > 0 ? ops[idx - 1].target : '';
        const nextTarget = idx + 1 < ops.length ? ops[idx + 1].target : '';
        if (CONSONANTS.has(op.target) && (prevTarget === op.target || nextTarget === op.target)) {
          detected.add('double_consonne');
        } else {
          detected.add('lettre_manquante');
        }
      }
      continue;
    }

    if (op.type === 'extra') {
      if (/[-' ]/.test(op.input)) {
        detected.add('trait_union_ou_apostrophe');
      } else {
        const prevInput = idx > 0 ? ops[idx - 1].input : '';
        const nextInput = idx + 1 < ops.length ? ops[idx + 1].input : '';
        if (CONSONANTS.has(op.input) && (prevInput === op.input || nextInput === op.input)) {
          detected.add('double_consonne');
        } else {
          detected.add('lettre_en_trop');
        }
      }
    }
  }

  const errorTypes = Array.from(detected);
  return {
    isExact: false,
    normalizedInput,
    normalizedTarget,
    ops,
    errorTypes,
    errorLabels: errorTypes.map((t) => ERROR_LABELS[t] || t)
  };
}
