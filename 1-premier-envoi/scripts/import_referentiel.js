#!/usr/bin/osascript -l JavaScript
/**
 * Script officiel d'import et de vérification du référentiel PDF
 * Mots à croquer — Épellation — The École (Édition 2026-2027)
 *
 * Utilise PDFKit natif de macOS pour extraire fidèlement les 32 pages du PDF officiel,
 * produire les 8 fichiers JSON dans data/2026-2027/ sans aucune altération linguistique,
 * et générer le rapport de contrôle et l'audit de prononciation.
 */

ObjC.import("PDFKit");
ObjC.import("Foundation");

const EDITION = "2026-2027";
const PROJECT_ROOT = "/Users/macam/.gemini/antigravity/scratch/mots-a-croquer";
const PDF_PATH = `${PROJECT_ROOT}/source-docs/referentiel-officiel.pdf`;
const DATA_DIR = `${PROJECT_ROOT}/data/${EDITION}`;

const LEVEL_SLUGS = {
  "CP": "cp",
  "CE1": "ce1",
  "CE2": "ce2",
  "CM1": "cm1",
  "CM2": "cm2",
  "6e": "6e",
  "5e": "5e",
  "4e": "4e"
};

const KNOWN_NATURES = [
  "nom masculin",
  "nom féminin",
  "adjectif",
  "adverbe",
  "verbe"
];

function ensureDir(dirPath) {
  const fm = $.NSFileManager.defaultManager;
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(dirPath, true, $(), $());
}

function writeUtf8(filePath, content) {
  const str = $.NSString.stringWithString(content);
  const ok = str.writeToFileAtomicallyEncodingError(filePath, true, $.NSUTF8StringEncoding, $());
  if (!ok) {
    throw new Error(`Impossible d'écrire le fichier : ${filePath}`);
  }
}

function pad3(n) {
  return String(n).padStart(3, "0");
}

function parsePdf() {
  const url = $.NSURL.fileURLWithPath(PDF_PATH);
  const doc = $.PDFDocument.alloc.initWithURL(url);
  if (!doc || doc.isNil()) {
    throw new Error(`Impossible d'ouvrir le PDF : ${PDF_PATH}`);
  }

  const pageCount = Number(doc.pageCount);
  if (pageCount !== 32) {
    throw new Error(`Nombre de pages inattendu : ${pageCount} (attendu : 32)`);
  }

  const byLevel = {};
  const allEntries = [];
  const rawPages = [];
  const warnings = [];
  const pdfHeaders = new Set();

  for (let p = 0; p < pageCount; p++) {
    const pageText = ObjC.unwrap(doc.pageAtIndex(p).string);
    rawPages.push(`=== PAGE ${p + 1} ===\n${pageText}`);
    const lines = pageText
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    // Header check
    pdfHeaders.add(lines[0]);

    // Line 1: e.g. "CP | Palier 1"
    const headerMatch = lines[1].match(/^(CP|CE1|CE2|CM1|CM2|6e|5e|4e)\s*\|\s*Palier\s*(\d)$/);
    if (!headerMatch) {
      throw new Error(`En-tête niveau/palier inattendu page ${p + 1} : "${lines[1]}"`);
    }
    const niveau = headerMatch[1];
    const palier = parseInt(headerMatch[2], 10);
    const slug = LEVEL_SLUGS[niveau];

    if (!byLevel[slug]) {
      byLevel[slug] = {
        edition: EDITION,
        niveau,
        slug,
        sourcePdf: "referentiel-officiel.pdf",
        mots: []
      };
    }

    // Find start of table (after "N° Mot Nature Définition")
    let startIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^N°\s+Mot\s+Nature\s+Définition$/i.test(lines[i])) {
        startIdx = i + 1;
        break;
      }
    }
    if (startIdx === -1) {
      throw new Error(`En-tête de tableau introuvable page ${p + 1}`);
    }

    // Filter out footer line like "800 mots de la cuisine et de l’alimentation | CP à 4e 1 / 32"
    const bodyLines = [];
    for (let i = startIdx; i < lines.length; i++) {
      const l = lines[i];
      if (/^800 mots de la cuisine/i.test(l)) continue;
      if (/^\d+\s*\/\s*32$/.test(l)) continue;
      bodyLines.push(l);
    }

    // Parse entries: each entry begins with "<numero> <mot> <nature> <definition...>"
    const pageEntries = [];
    const expectedStart = (palier - 1) * 25 + 1;
    let current = null;

    for (const line of bodyLines) {
      const entryMatch = line.match(
        /^(\d{1,3})\s+(\S+)\s+(nom masculin|nom féminin|adjectif|adverbe|verbe)\s+(.+)$/
      );
      if (entryMatch) {
        const numero = parseInt(entryMatch[1], 10);
        const expectedNext = current ? current.numero + 1 : expectedStart;
        if (numero === expectedNext) {
          if (current) pageEntries.push(current);
          const mot = entryMatch[2].normalize("NFC");
          const nature = entryMatch[3].normalize("NFC");
          const definition = entryMatch[4].normalize("NFC");
          current = {
            id: `${EDITION}-${slug}-${pad3(numero)}`,
            edition: EDITION,
            niveau,
            palier,
            numero,
            mot,
            nature,
            definition
          };
          continue;
        }
      }
      // Continuation of definition on next line
      if (!current) {
        throw new Error(`Ligne orpheline page ${p + 1} : "${line}"`);
      }
      current.definition = `${current.definition} ${line.normalize("NFC")}`;
    }
    if (current) pageEntries.push(current);

    if (pageEntries.length !== 25) {
      throw new Error(
        `Page ${p + 1} (${niveau} Palier ${palier}) : ${pageEntries.length} mots extraits (attendu : 25)`
      );
    }

    for (const entry of pageEntries) {
      byLevel[slug].mots.push(entry);
      allEntries.push(entry);
    }
  }

  return { byLevel, allEntries, rawPages, pdfHeaders: Array.from(pdfHeaders), warnings };
}

function buildPronunciationAudit(allEntries) {
  const loanwordsAndTricky = new Set([
    "accra", "rougail", "colombo", "poutine", "tapioca", "socca", "quinoa",
    "dacquoise", "kouglof", "pithiviers", "sumac", "manioc", "mesclun",
    "tamarin", "rutabaga", "cédrat", "salsifis", "salpêtre", "combava",
    "topinambour", "chiboust", "kumquat", "bouillabaisse", "œnologie",
    "crozet", "badiane", "cotriade", "panisse", "romanesco", "cardamome",
    "genièvre", "diot", "truffade", "pounti", "scorsonère", "chiqueter",
    "crosne", "tahini", "tielle", "soubressade", "pissaladière", "waterzoï",
    "shiitaké", "kig-ha-farz", "oca", "mouna", "rancio", "bugne", "mique",
    "galanga", "bretzel", "munster", "raifort", "fenugrec", "salpicon",
    "chayote", "streusel", "gribiche", "mélilot", "aspérule", "fénétra",
    "corossol", "farcement", "hysope", "gibelotte", "pastilla", "pérille",
    "fricandeau", "chérimole", "escabèche", "sapotille", "physalis",
    "spaetzle", "quetsche", "christophine", "baeckeoffe", "flammekueche",
    "potjevleesch", "kouign-amann", "aïoli", "maceron", "livarot", "baklava",
    "mirepoix", "chervis", "makrout", "meurette", "bourride", "pochouse",
    "arroche", "harissa", "gorgonzola", "mascarpone", "chermoula", "cubèbe",
    "tétragone", "salmis", "maniguette", "zlabia", "mozzarella", "msemen",
    "sfenj", "myrobolan", "limoncello", "hélianti", "duxelles", "baghrir",
    "chaptalisation", "chichoumeille", "botrytisé", "mélanoïdine",
    "thixotrope", "stracciatella", "bibeleskaes", "m'hanncha", "cynorrhodon"
  ]);

  const knownHomophonesOrAmbiguous = new Set([
    "bar", "cru", "sel", "pain", "lait", "verre", "pâte", "mûre", "moule",
    "flan", "pois", "veau", "pêche", "glace", "thé", "plat", "pot", "frais",
    "poêle", "amande", "cèpe", "thym", "câpre", "singer", "suer", "rouille",
    "pastel", "salmis", "nèfle", "farce", "opéra", "bouchon", "charlotte",
    "religieuse", "financier", "canapé", "éclair", "marron", "graine", "mie"
  ]);

  const audit = {
    edition: EDITION,
    generatedAt: new Date().toISOString(),
    note: "Métadonnées séparées du référentiel officiel. Cas signalés pour vérification humaine de la prononciation (Web Speech API) et de la désambiguïsation.",
    specialCharacters: {
      ligaturesOe: [],
      apostrophes: [],
      hyphens: [],
      diaereses: []
    },
    loanwordsToVerifyAudio: [],
    homophonesOrAmbiguous: [],
    pdfNotesPreservedAsIs: [
      {
        id: `${EDITION}-ce1-008`,
        mot: "moule",
        note: "Classé « nom féminin » dans le PDF officiel avec la définition « Récipient qui donne sa forme à une préparation. ». Conservé strictement tel quel conformément à la section 2."
      },
      {
        id: `${EDITION}-cm1-068`,
        mot: "religieuse",
        note: "Définition du PDF officiel : « Pâtisserie allongée garnie de crème. ». Conservée strictement telle quelle conformément à la section 2."
      }
    ]
  };

  for (const e of allEntries) {
    if (/[œæ]/i.test(e.mot)) audit.specialCharacters.ligaturesOe.push({ id: e.id, mot: e.mot, niveau: e.niveau });
    if (/['’]/.test(e.mot)) audit.specialCharacters.apostrophes.push({ id: e.id, mot: e.mot, niveau: e.niveau });
    if (/-/.test(e.mot)) audit.specialCharacters.hyphens.push({ id: e.id, mot: e.mot, niveau: e.niveau });
    if (/[ïëüäöÿ]/i.test(e.mot)) audit.specialCharacters.diaereses.push({ id: e.id, mot: e.mot, niveau: e.niveau });
    if (loanwordsAndTricky.has(e.mot)) {
      audit.loanwordsToVerifyAudio.push({ id: e.id, mot: e.mot, niveau: e.niveau, palier: e.palier });
    }
    if (knownHomophonesOrAmbiguous.has(e.mot)) {
      audit.homophonesOrAmbiguous.push({ id: e.id, mot: e.mot, niveau: e.niveau, nature: e.nature });
    }
  }

  return audit;
}

function run() {
  ensureDir(DATA_DIR);

  const { byLevel, allEntries, rawPages, pdfHeaders } = parsePdf();

  // Strict verification checks
  if (allEntries.length !== 800) {
    throw new Error(`Total attendu : 800 mots, obtenu : ${allEntries.length}`);
  }

  const ids = new Set();
  const levelCounts = {};
  const natureCounts = {};
  const duplicatesAcrossLevels = [];
  const seenWords = new Map();

  for (const slug of Object.values(LEVEL_SLUGS)) {
    const levelObj = byLevel[slug];
    if (!levelObj || levelObj.mots.length !== 100) {
      throw new Error(`Niveau ${slug} incomplet : ${levelObj ? levelObj.mots.length : 0} mots`);
    }
    levelCounts[slug] = { total: levelObj.mots.length, paliers: { 1: 0, 2: 0, 3: 0, 4: 0 } };

    for (let i = 0; i < levelObj.mots.length; i++) {
      const m = levelObj.mots[i];
      if (m.numero !== i + 1) {
        throw new Error(`Numérotation rompue dans ${slug} : attendu ${i + 1}, obtenu ${m.numero}`);
      }
      const expectedPalier = Math.floor(i / 25) + 1;
      if (m.palier !== expectedPalier) {
        throw new Error(`Palier rompu dans ${slug} #${m.numero}`);
      }
      if (ids.has(m.id)) {
        throw new Error(`Identifiant dupliqué : ${m.id}`);
      }
      ids.add(m.id);
      levelCounts[slug].paliers[m.palier]++;
      natureCounts[m.nature] = (natureCounts[m.nature] || 0) + 1;

      if (seenWords.has(m.mot)) {
        duplicatesAcrossLevels.push({ mot: m.mot, first: seenWords.get(m.mot), second: m.id });
      } else {
        seenWords.set(m.mot, m.id);
      }
    }

    writeUtf8(`${DATA_DIR}/${slug}.json`, JSON.stringify(levelObj, null, 2) + "\n");
  }

  const audit = buildPronunciationAudit(allEntries);
  writeUtf8(`${DATA_DIR}/pronunciation-audit.json`, JSON.stringify(audit, null, 2) + "\n");

  const editionMeta = {
    edition: EDITION,
    title: "Mots à croquer — Épellation — The École",
    theme: "Cuisine et alimentation",
    sourcePdf: "referentiel-officiel.pdf",
    pdfHeadersDetected: pdfHeaders,
    headerDiscrepancyNote: "Le logo officiel affiche « The École 2026 » tandis que le PDF officiel affiche « FRENCH SPELLING BEE 2027 ». L'identifiant d'édition retenu est 2026-2027.",
    totalWords: allEntries.length,
    levels: Object.entries(LEVEL_SLUGS).map(([label, slug]) => ({
      slug,
      label,
      file: `${slug}.json`,
      count: levelCounts[slug].total,
      paliers: levelCounts[slug].paliers
    })),
    natureDistribution: natureCounts,
    duplicateWordsAcrossLevels: duplicatesAcrossLevels,
    verifiedAt: new Date().toISOString()
  };
  writeUtf8(`${DATA_DIR}/edition.json`, JSON.stringify(editionMeta, null, 2) + "\n");
  writeUtf8(`${PROJECT_ROOT}/scripts/pdf-extract.txt`, rawPages.join("\n\n") + "\n");

  console.log(`SUCCESS: ${allEntries.length} mots importés et vérifiés dans ${DATA_DIR}`);
  console.log(`Natures: ${JSON.stringify(natureCounts)}`);
  console.log(`Doublons inter-niveaux: ${duplicatesAcrossLevels.length}`);
  console.log(`Emprunts/prononciation à valider: ${audit.loanwordsToVerifyAudio.length}`);
}

run();
