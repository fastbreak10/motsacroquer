/**
 * Fonction dédiée aux noms français des lettres, accents, ligatures et signes (Section 7)
 * Utilisée pour l'épellation orale (Menu des mots, Jury, À vos lettres !).
 */

const CHAR_MAP = {
  a: { display: 'a', spoken: 'a' },
  b: { display: 'b', spoken: 'b' },
  c: { display: 'c', spoken: 'c' },
  d: { display: 'd', spoken: 'd' },
  e: { display: 'e', spoken: 'e' },
  f: { display: 'f', spoken: 'f' },
  g: { display: 'g', spoken: 'g' },
  h: { display: 'h', spoken: 'hache' },
  i: { display: 'i', spoken: 'i' },
  j: { display: 'j', spoken: 'j' },
  k: { display: 'k', spoken: 'k' },
  l: { display: 'l', spoken: 'l' },
  m: { display: 'm', spoken: 'm' },
  n: { display: 'n', spoken: 'n' },
  o: { display: 'o', spoken: 'o' },
  p: { display: 'p', spoken: 'p' },
  q: { display: 'q', spoken: 'q' },
  r: { display: 'r', spoken: 'r' },
  s: { display: 's', spoken: 's' },
  t: { display: 't', spoken: 't' },
  u: { display: 'u', spoken: 'u' },
  v: { display: 'v', spoken: 'v' },
  w: { display: 'w', spoken: 'double v' },
  x: { display: 'x', spoken: 'x' },
  y: { display: 'y', spoken: 'i grec' },
  z: { display: 'z', spoken: 'z' },

  // Lettres accentuées et cédille
  à: { display: 'a accent grave', spoken: 'a accent grave' },
  â: { display: 'a accent circonflexe', spoken: 'a accent circonflexe' },
  ä: { display: 'a tréma', spoken: 'a tréma' },
  æ: { display: 'a e dans l’a (æ)', spoken: 'e dans l’a' },
  ç: { display: 'c cédille', spoken: 'c cédille' },
  é: { display: 'e accent aigu', spoken: 'e accent aigu' },
  è: { display: 'e accent grave', spoken: 'e accent grave' },
  ê: { display: 'e accent circonflexe', spoken: 'e accent circonflexe' },
  ë: { display: 'e tréma', spoken: 'e tréma' },
  î: { display: 'i accent circonflexe', spoken: 'i accent circonflexe' },
  ï: { display: 'i tréma', spoken: 'i tréma' },
  ô: { display: 'o accent circonflexe', spoken: 'o accent circonflexe' },
  ö: { display: 'o tréma', spoken: 'o tréma' },
  œ: { display: 'e dans l’o (œ)', spoken: 'e dans l’o' },
  ù: { display: 'u accent grave', spoken: 'u accent grave' },
  û: { display: 'u accent circonflexe', spoken: 'u accent circonflexe' },
  ü: { display: 'u tréma', spoken: 'u tréma' },
  ÿ: { display: 'y tréma', spoken: 'i grec tréma' },

  // Signes
  "'": { display: 'apostrophe', spoken: 'apostrophe' },
  '’': { display: 'apostrophe', spoken: 'apostrophe' },
  '-': { display: 'trait d’union', spoken: 'trait d’union' },
  ' ': { display: 'espace', spoken: 'espace' }
};

/**
 * Retourne les noms français d'un caractère (affichage & lecture vocale).
 */
export function getFrenchCharInfo(rawChar) {
  const ch = String(rawChar || '').normalize('NFC');
  const lower = ch.toLowerCase();
  const entry = CHAR_MAP[lower];
  if (entry) {
    return {
      char: ch,
      displayName: entry.display,
      spokenName: entry.spoken
    };
  }
  return {
    char: ch,
    displayName: ch,
    spokenName: ch
  };
}

export function getFrenchCharName(rawChar) {
  return getFrenchCharInfo(rawChar).displayName;
}

export function getFrenchCharSpokenName(rawChar) {
  return getFrenchCharInfo(rawChar).spokenName;
}

/**
 * Décompose un mot en tableau d'éléments d'épellation française.
 */
export function decomposeWordForSpelling(word) {
  const nfc = String(word || '').normalize('NFC');
  return Array.from(nfc).map((char, index) => ({
    index,
    ...getFrenchCharInfo(char)
  }));
}

/**
 * Formate l'épellation complète lisible pour un jury ou une fiche.
 */
export function formatFrenchSpellingLine(word) {
  return decomposeWordForSpelling(word)
    .map((item) => item.displayName)
    .join(' · ');
}

export const FRENCH_SPECIAL_KEYS = [
  'à', 'â', 'ä', 'æ', 'é', 'è', 'ê', 'ë',
  'î', 'ï', 'ô', 'ö', 'œ', 'ù', 'û', 'ü', 'ÿ', 'ç',
  "'", '-', ' '
];
