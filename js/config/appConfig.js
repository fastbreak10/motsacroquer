/**
 * Configuration centralisée — Mots à croquer — Épellation — The École
 * Édition validée : 2026-2027 (Section 13 : année, thème, palette, seuils, paliers, règles, ressources)
 */

export const APP_CONFIG = {
  edition: '2026-2027',
  schemaVersion: 1,
  title: 'Mots à croquer',
  subtitle: 'Épellation — The École 2026-2027',
  theme: 'Cuisine et alimentation',
  dataBasePath: './data/2026-2027',

  palette: {
    ink: '#003B49',
    sky: '#00A3E0',
    red: '#EF3B43',
    gold: '#FFC72C',
    mint: '#BFEDE4',
    lavender: '#EBD7FF',
    white: '#FFFFFF'
  },

  levels: [
    { slug: 'cp',  label: 'CP',  icon: './assets/niveaux/cp.png',  ageBand: 'cycle2', defaultSessionSize: 5,  guidedDefault: true },
    { slug: 'ce1', label: 'CE1', icon: './assets/niveaux/ce1.png', ageBand: 'cycle2', defaultSessionSize: 5,  guidedDefault: true },
    { slug: 'ce2', label: 'CE2', icon: './assets/niveaux/ce2.png', ageBand: 'cycle3', defaultSessionSize: 10, guidedDefault: false },
    { slug: 'cm1', label: 'CM1', icon: './assets/niveaux/cm1.png', ageBand: 'cycle3', defaultSessionSize: 10, guidedDefault: false },
    { slug: 'cm2', label: 'CM2', icon: './assets/niveaux/cm2.png', ageBand: 'cycle3', defaultSessionSize: 10, guidedDefault: false },
    { slug: '6e',  label: '6e',  icon: './assets/niveaux/6e.png',  ageBand: 'college', defaultSessionSize: 10, guidedDefault: false },
    { slug: '5e',  label: '5e',  icon: './assets/niveaux/5e.png',  ageBand: 'college', defaultSessionSize: 10, guidedDefault: false },
    { slug: '4e',  label: '4e',  icon: './assets/niveaux/4e.png',  ageBand: 'college', defaultSessionSize: 10, guidedDefault: false }
  ],

  paliers: [
    { id: 1, label: 'Palier 1', range: '1–25',   min: 1,  max: 25,  icon: './assets/paliers/palier-1.png' },
    { id: 2, label: 'Palier 2', range: '26–50',  min: 26, max: 50,  icon: './assets/paliers/palier-2.png' },
    { id: 3, label: 'Palier 3', range: '51–75',  min: 51, max: 75,  icon: './assets/paliers/palier-3.png' },
    { id: 4, label: 'Palier 4', range: '76–100', min: 76, max: 100, icon: './assets/paliers/palier-4.png' }
  ],

  activities: [
    {
      id: 'menu',
      title: 'Le menu des mots',
      icon: './assets/activites/menu.png',
      integratedTitle: false,
      shortDesc: 'Découvrir les mots, écouter leur épellation et réviser en cartes mémoire.',
      category: 'consultation',
      countsTowardMastery: false,
      tutorialSteps: [
        'Explore la liste officielle, filtre par palier, nature ou statut, ou lance une recherche.',
        'Écoute la prononciation du mot ou son épellation lettre par lettre en français.',
        'Passe en mode Cartes mémoire pour tester ta mémoire avant de révéler le mot.'
      ]
    },
    {
      id: 'dictee',
      title: 'La dictée du chef',
      icon: './assets/activites/dictee.png',
      integratedTitle: false,
      shortDesc: 'Écouter le mot, l’écrire en autonomie et comparer à la graphie officielle.',
      category: 'spelling_autonomous',
      countsTowardMastery: true,
      tutorialSteps: [
        'Clique sur Écouter le mot autant de fois que nécessaire.',
        'Saisis l’orthographe exacte au clavier (le clavier français à l’écran aide pour les accents et œ).',
        'En cas d’erreur, recopie le mot correctement : il reviendra plus tard dans la session.'
      ]
    },
    {
      id: 'salade',
      title: 'La salade de lettres',
      icon: './assets/activites/salade.png',
      integratedTitle: false,
      shortDesc: 'Remettre les lettres mélangées dans le bon ordre par clic ou glisser-déposer.',
      category: 'manipulation',
      countsTowardMastery: false,
      tutorialSteps: [
        'Clique sur les lettres (ou glisse-les) pour reconstruire le mot dans l’ordre.',
        'Clique sur une lettre déjà placée pour la retirer, ou utilise Effacer.',
        'Tu peux écouter le mot ou afficher sa définition si tu as besoin d’un coup de pouce.'
      ]
    },
    {
      id: 'ingredient',
      title: 'L’ingrédient manquant',
      icon: './assets/activites/ingredient.png',
      integratedTitle: false,
      shortDesc: 'Compléter les lettres, syllabes ou accents manquants d’un mot.',
      category: 'completion',
      countsTowardMastery: true, // Uniquement en saisie autonome sans aide
      tutorialSteps: [
        'Observe les lettres visibles et écoute le mot.',
        'Complète l’élément manquant (choix guidés en CP–CE1, saisie autonome ensuite).',
        'Attention aux accents, doubles consonnes et lettres muettes !'
      ]
    },
    {
      id: 'mystere',
      title: 'Le mot mystère',
      icon: './assets/activites/mystere.png',
      integratedTitle: false,
      shortDesc: 'Retrouver le mot exact à partir de sa définition officielle.',
      category: 'comprehension',
      countsTowardMastery: true, // Uniquement en récupération libre sans aide
      tutorialSteps: [
        'Lis ou écoute la définition officielle du mot mystère.',
        'Trouve le mot correspondant (choix guidés en CP–CE1, saisie libre ensuite).',
        'Des indices facultatifs (nature, initiale, nombre de lettres) sont disponibles.'
      ]
    },
    {
      id: 'pieges',
      title: 'Gare aux pièges !',
      icon: './assets/activites/pieges.png',
      integratedTitle: false,
      shortDesc: 'Repérer la seule orthographe correcte parmi des pièges plausibles.',
      category: 'recognition',
      countsTowardMastery: false,
      tutorialSteps: [
        'Écoute le mot ou lis sa définition.',
        'Choisis l’unique écriture conforme au référentiel officiel.',
        'Cette activité entraîne l’œil : la reconnaissance ne remplace pas l’écriture autonome.'
      ]
    },
    {
      id: 'brigade',
      title: 'La brigade des mots',
      icon: './assets/activites/brigade.png',
      integratedTitle: false,
      shortDesc: 'Identifier la nature grammaticale officielle de chaque mot.',
      category: 'grammar',
      countsTowardMastery: false,
      tutorialSteps: [
        'Observe le mot et sa définition (avec écoute audio si besoin).',
        'Choisis sa nature grammaticale : nom, verbe, adjectif ou adverbe.',
        'Tes progrès en grammaire sont suivis séparément de l’orthographe.'
      ]
    },
    {
      id: 'erreurs',
      title: 'Réviser mes erreurs',
      icon: './assets/activites/erreurs.png',
      integratedTitle: false,
      shortDesc: 'Retravailler tes mots fragiles à travers des exercices variés.',
      category: 'review',
      countsTowardMastery: true, // Selon l'épreuve autonome tirée
      tutorialSteps: [
        'L’application sélectionne tes erreurs passées, réussites aidées et mots à consolider.',
        'Les exercices varient automatiquement et les mots ratés reviennent après d’autres mots.',
        'Si tu n’as aucune erreur en attente, une session de révision libre te est proposée.'
      ]
    },
    {
      id: 'spelling-bee',
      title: 'Le Grand Spelling Bee',
      icon: './assets/activites/spelling-bee.png',
      integratedTitle: false,
      shortDesc: 'Simulation officielle du concours : mode écrit strict ou oral avec jury.',
      category: 'exam',
      countsTowardMastery: true,
      tutorialSteps: [
        'Choisis le mode Écrit autonome (règlement concours strict : répétition, définition et nature uniquement) ou le mode Oral avec jury humain.',
        'En mode concours, aucune aide orthographique n’est autorisée et les accents/signes comptent.',
        'Un bilan complet est dressé à la fin de la série.'
      ]
    },
    {
      id: 'a-vos-lettres',
      title: 'À vos lettres !',
      icon: './assets/activites/a-vos-lettres.png',
      integratedTitle: true, // Exception validée Section 3 : ne pas dupliquer le titre visuellement
      shortDesc: 'Épeler le mot lettre par lettre en entendant chaque nom français.',
      category: 'letter_spelling',
      countsTowardMastery: true, // Clavier complet sans aide uniquement (guidé = réussite accompagnée)
      tutorialSteps: [
        'Écoute le mot puis sélectionne chaque lettre dans l’ordre.',
        'Chaque touche prononce le nom français de la lettre ou du signe (accent aigu, circonflexe, œ, trait d’union…).',
        'Le mode clavier guidé aide à démarrer ; le mode clavier complet entraîne l’autonomie complète.'
      ]
    }
  ],

  badges: [
    { id: 'apprenti',        label: 'Apprenti',        threshold: 5,   icon: './assets/badges/apprenti.png' },
    { id: 'commis',          label: 'Commis',          threshold: 15,  icon: './assets/badges/commis.png' },
    { id: 'chef-de-partie',  label: 'Chef de partie',  threshold: 30,  icon: './assets/badges/chef-de-partie.png' },
    { id: 'sous-chef',       label: 'Sous-chef',       threshold: 50,  icon: './assets/badges/sous-chef.png' },
    { id: 'chef-etoile',     label: 'Chef étoilé',     threshold: 75,  icon: './assets/badges/chef-etoile.png' },
    { id: 'maitre-des-mots', label: 'Maître des mots', threshold: 100, icon: './assets/badges/maitre-des-mots.png' }
  ],

  navIcons: {
    accueil: './assets/navigation/accueil.png',
    retour: './assets/navigation/retour.png',
    suivant: './assets/navigation/suivant.png',
    recommencer: './assets/navigation/recommencer.png',
    parametres: './assets/navigation/parametres.png',
    progression: './assets/navigation/progression.png',
    objectifs: './assets/navigation/objectifs.png',
    points: './assets/navigation/points.png',
    favoris: './assets/navigation/favoris.png',
    classement: './assets/navigation/classement.png',
    logo: './assets/logo/logo-officiel.png'
  },

  // Seuils confirmés (Section 9 & 10)
  mastery: {
    requiredDistinctSessions: 3,
    minSpanDaysBetweenFirstAndThird: 7
  },

  spacedRepetitionDays: [1, 3, 7, 14, 30],

  points: {
    autonomous: 10,
    aided: 5,
    afterCorrection: 2,
    antiFarmingCooldownMs: 10 * 60 * 1000 // Pas de farming par répétition immédiate (10 min sur le même mot)
  },

  sessionSizes: [5, 10, 20, 25, 'all'],
  spellingBeeSizes: [10, 20, 25, 'all'],

  // Règlement validé par défaut : Mode concours strict
  spellingBeeDefaultRules: {
    mode: 'strict', // répétition + définition + nature uniquement, aucune autre aide ni reprise
    allowRepeat: true,
    allowDefinition: true,
    allowNature: true,
    allowLengthHint: false,
    allowRetry: false,
    timerSeconds: 0 // Pas de chrono obligatoire
  },

  defaultSettings: {
    speechRate: 0.95,
    soundEffects: true,
    reducedMotion: false,
    largeText: false,
    highContrast: false,
    showFrenchKeyboard: true,
    autoReadQuestions: true,
    spellingBeeRules: {
      allowRepeat: true,
      allowDefinition: true,
      allowNature: true,
      allowRetry: false
    }
  }
};

export function getLevelConfig(slug) {
  return APP_CONFIG.levels.find((l) => l.slug === slug) || APP_CONFIG.levels[0];
}

export function getActivityConfig(id) {
  return APP_CONFIG.activities.find((a) => a.id === id) || null;
}

export function getPalierConfig(id) {
  return APP_CONFIG.paliers.find((p) => p.id === Number(id)) || null;
}
