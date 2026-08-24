/**
 * Internationalisation minimale : FR si la langue préférée du navigateur est
 * française (fr ou fr-*), EN pour tout le monde d'autre. Pas de sélecteur.
 * Toutes les chaînes de l'interface passent par ce module — aucune condition
 * linguistique dispersée dans les composants.
 *
 * Règle permanente (futur Ciel des vœux) : l'interface suit FR/EN, mais le
 * texte d'un vœu reste toujours dans sa langue originale, sans traduction.
 */

import type { ShowerPhase } from "@/lib/events/phase";

export type Lang = "fr" | "en";

/** Langue préférée = premier tag par poids q de l'en-tête Accept-Language. */
export function pickLang(acceptLanguage: string | null | undefined): Lang {
  if (!acceptLanguage) return "en";
  const first = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const qParam = params.find((p) => p.trim().startsWith("q="));
      const q = qParam ? parseFloat(qParam.split("=")[1]) : 1;
      return { tag: tag.trim().toLowerCase(), q: Number.isFinite(q) ? q : 0 };
    })
    .sort((a, b) => b.q - a.q)[0];
  return first?.tag === "fr" || first?.tag.startsWith("fr-") ? "fr" : "en";
}

export interface Strings {
  /**
   * Cycle de vie de l'événement. Le titre dit où en est la pluie, le corps
   * l'explique avec les dates de l'événement, jamais des dates codées ici.
   */
  eventTitle: Record<ShowerPhase, string>;
  eventBody: {
    upcoming: (debut: string, nuitDuMax: string) => string;
    rising: (nuitDuMax: string, nuits: number | null) => string;
    peak: string;
    fading: (fin: string) => string;
    ended: string;
  };
  /**
   * FERMETURE DES VŒUX. Le geste appartient aux Perséides : hors saison, il
   * n'est pas désactivé sans un mot, il est expliqué et remplacé par l'archive.
   * Le millésime vient des dates de l'événement, jamais d'un littéral.
   */
  wishesClosed: {
    /** Après la saison. */
    title: string;
    /** Avant la saison : ils n'ont pas encore ouvert, ils ne sont pas refermés. */
    notYet: string;
    /** Après la saison. Les étoiles filantes viennent de partir. */
    body: (annee: number) => string;
    /** Avant la saison. Elles approchent : rien ne s'est encore éloigné. */
    bodyNotYet: (annee: number) => string;
    archiveCta: (annee: number) => string;
    comeBack: (annee: number) => string;
  };
  /**
   * Description de partage et de référencement, par phase. Elle dit où en est
   * l'événement et ce que la page permet de faire : une description figée
   * finirait par annoncer un maximum passé depuis des mois.
   */
  eventMeta: Record<ShowerPhase, string>;
  cta: string;
  statusLocating: string;
  statusSequence: string[];
  deniedHint: string;
  cityPlaceholder: string;
  citySubmit: string;
  cityNotFound: string;
  citySearchFailed: string;
  analysisFailed: string;
  /** Preuve que les alentours ont été comparés, quand aucune option n'est actionable. */
  aroundYouTitle: string;
  aroundYouCompared: string;
  darkestFoundLabel: string;
  darkestAt: (place: string) => string;
  darkestFigures: (score: number, km: number, minutes: number) => string;
  darkerNotWorth: string;
  seePlace: string;
  stayStrongBody: string;
  decisionStayGood: string;
  decisionStayLimited: string;
  decisionBestChoice: string;
  decisionWorthTrip: string;
  stayGoodBody: string;
  stayLimitedBody: string;
  howItWorksLink: string;
  howItWorksShort: string;
  /**
   * Nuance affichée quand le trajet recommandé demande un vrai effort :
   * ce qu'un meilleur emplacement immédiat apporte, et ce que seul le
   * déplacement peut aller chercher. Voir components/SpotFinder.tsx.
   */
  localCheckTitle: string;
  localCheckAction: string;
  localCheckWhy: string;
  moreOptions: string;
  moreOptionsHint: string;
  gainTitle: string;
  hereLabel: string;
  thereLabel: string;
  scoreOutOf: (score: number) => string;
  comparisonSpoken: (
    here: string,
    there: string,
    place: string,
    ratio: string | null
  ) => string;
  distanceAside: (km: number) => string;
  furtherAfield: string;
  driveMinutes: (minutes: number) => string;
  distanceOnly: (km: number) => string;
  proofDarker: (ratio: string) => string;
  darkerShort: (ratio: string) => string;
  qualityProof: (sky: string, score: number) => string;
  conditionsLine: (weather: string, moon: string) => string;
  roleTitles: {
    balanced: string;
    local_escape: string;
    best_sky: string;
    local_setting: string;
  };
  localSettingNote: string;
  stayGuidance: string;
  worthBadges: { strong: string; fair: string };
  stayAltNote: string;
  moonLabel: string;
  moonNew: string;
  moonFull: string;
  moonOptimal: string;
  moonPercent: (percent: number) => string;
  moonSetAt: (time: string) => string;
  moonRiseAt: (time: string) => string;
  bestWindowLine: (start: string, end: string) => string;
  goThere: string;
  labelTrip: string;
  skyLabels: string[]; // index = rang 0 (pire) → 6 (meilleur)
  skyUnknown: string;
  cloudLabel: (percent: number) => string;
  tripValue: (km: number, minutes: number | null) => string;
  darker: (ratio: string) => string;
  darkerSub: string;
  nearTown: (town: string) => string;
  areaName: (town: string | null) => string;
  areaHint: string;
  kindNames: Record<string, string>;
  noRecommendation: string;
  analyzedFooter: (count: number) => string;
  restart: string;
  refreshConditions: string;
  chooseAnotherPlace: string;
  tryAnotherLocation: string;
  useMyLocation: string;
  locationFieldLabel: string;
  locationPlaceholder: string;
  invalidCoordinates: string;
  placeNotFound: string;
  analyzeHere: string;
  cancel: string;
  myLocation: string;
  analyzingPlace: (label: string) => string;
  tonightTitle: string;
  bestWindowLabel: string;
  peakLabel: string;
  peakAround: (hour: string) => string;
  peakBetween: (start: string, end: string) => string;
  improvementRadiant: string;
  improvementConditions: (hour: string) => string;
  improvementMixed: string;
  windowNow: string;
  windowStartsAt: (hour: string) => string;
  windowUntil: (hour: string) => string;
  windowPassed: string;
  noNightTitle: string;
  noNightBody: string;
  whereToLookLabel: string;
  cardinals: Record<string, string>;
  /**
   * Formes complètes « d'où viennent les météores ». Jamais composées à la
   * volée : « vers le est » et « vers le ouest » sont fautifs en français,
   * l'élision dépend de la direction.
   */
  cardinalsFrom: Record<string, string>;
  compassLetters: { N: string; E: string; S: string; W: string };
  lookAdvice: string;
  lookAnywhere: string;
  radiantOrigin: (fromDirection: string, deg: number) => string;
  radiantBelowHorizon: string;
  darkAdaptHint: string;
  safetyTitle: string;
  safetyNote: string;
  privacyLink: string;
  withLovable: string;
  wishCta: string;
  skyCta: string;
  wishTitle: string;
  wishPrompt: string;
  wishPlaceholder: string;
  wishMeta: (length: number, max: number) => string;
  wishNamePlaceholder: string;
  wishNeedWish: string;
  wishNeedName: string;
  wishPrivacy: string;
  madeBy: string;
  wishSend: string;
  wishSent: string;
  skyListening: string;
  /** Le ciel a répondu, et il est vide. À ne jamais confondre avec l'attente. */
  skyEmpty: string;
  soundLabel: string;
  soundOff: string;
}

const fr: Strings = {
  eventTitle: {
    upcoming: "Les Perséides approchent",
    rising: "Les Perséides sont de retour",
    peak: "C'est le maximum des Perséides",
    fading: "Le maximum est passé",
    ended: "Les Perséides s'éloignent. Le ciel continue.",
  },
  eventBody: {
    upcoming: (debut, nuitDuMax) =>
      `Elles deviennent actives le ${debut}. Maximum attendu ${nuitDuMax}.`,
    rising: (nuitDuMax, nuits) =>
      nuits === 1
        ? "Leur activité monte vers le maximum, attendu demain soir."
        : `Leur activité monte vers le maximum, attendu ${nuitDuMax}.`,
    peak: "C'est cette nuit qu'elles sont les plus nombreuses.",
    fading: (fin) =>
      `Elles restent actives jusqu'au ${fin}, mais leur activité décroît.`,
    ended:
      "D'autres moments méritent de lever les yeux. Perseides continuera de t'indiquer ceux qui valent réellement le détour.",
  },
  wishesClosed: {
    title: "Les vœux sont refermés pour cette année.",
    notYet: "Les vœux rouvriront avec les Perséides.",
    body: (annee) =>
      `Les étoiles filantes se sont éloignées, mais les vœux confiés au ciel en ${annee} restent ici.`,
    bodyNotYet: (annee) =>
      `En attendant, les vœux confiés au ciel en ${annee} sont toujours là.`,
    archiveCta: (annee) => `Voir les vœux de ${annee}`,
    comeBack: (annee) =>
      `Rendez-vous en août ${annee} pour en confier un nouveau.`,
  },
  eventMeta: {
    upcoming:
      "Les Perséides arrivent. Perseides te dira où aller pour les voir, et à quelle heure regarder.",
    rising:
      "Les Perséides sont actives. Trouve le ciel le plus sombre autour de toi, et le meilleur moment de la nuit.",
    peak: "C'est le maximum des Perséides. Trouve où aller ce soir, et à quelle heure regarder.",
    fading:
      "Le maximum est passé, les Perséides restent visibles. Trouve le ciel le plus sombre autour de toi.",
    ended:
      "Les Perséides 2026 sont terminées. Le ciel des vœux, lui, reste ouvert.",
  },
  cta: "Trouver mon spot",
  statusLocating: "On te localise…",
  statusSequence: [
    "On regarde le ciel…",
    "On s'éloigne des lumières…",
    "On cherche les zones les plus sombres…",
    "On trouve où t'emmener…",
  ],
  deniedHint: "Sans ta position, indique une ville pour analyser son ciel.",
  cityPlaceholder: "Ville",
  citySubmit: "OK",
  cityNotFound: "Ville introuvable. Essaie une autre orthographe.",
  citySearchFailed: "Recherche de la ville impossible. Réessaie.",
  analysisFailed: "L'analyse du ciel a échoué. Réessaie dans un instant.",
  aroundYouTitle: "Analyse des alentours",
  aroundYouCompared:
    "Les zones accessibles autour de toi ont été comparées.",
  darkestFoundLabel: "Ciel le plus sombre trouvé",
  darkestAt: (place) => `près de ${place}`,
  darkestFigures: (score, km, minutes) =>
    `${score}/100 · ${km} km · environ ${minutes} min`,
  darkerNotWorth:
    "Le gain ne justifie pas le trajet selon notre analyse ce soir.",
  seePlace: "Voir ce lieu",
  stayStrongBody:
    "Tu as déjà de très bonnes conditions. Notre analyse n'a trouvé aucun gain assez important pour justifier un déplacement.",
  decisionStayGood: "Reste ici ce soir",
  decisionStayLimited: "Reste dans ton secteur",
  decisionBestChoice: "Le meilleur choix ce soir",
  decisionWorthTrip: "Ça vaut le trajet",
  stayGoodBody:
    "Ton ciel est déjà assez bon pour observer les Perséides. Il existe plus sombre plus loin, mais le gain ne justifie pas le trajet ce soir.",
  stayLimitedBody: "Les conditions sont limitées cette nuit, et aucun déplacement analysé ne les améliore assez pour valoir le trajet.",
  howItWorksLink: "Comment Perseides choisit ce lieu ?",
  howItWorksShort: "Comment ça marche ?",
  localCheckTitle: "Avant de faire la route",
  localCheckAction:
    "Cherche d'abord un endroit dégagé, sans lampadaire visible : c'est ce qui laisse tes yeux s'adapter à l'obscurité.",
  localCheckWhy:
    "Le halo des villes voisines, lui, porte à des dizaines de kilomètres. Seul le trajet le laisse derrière.",
  moreOptions: "Autres options",
  moreOptionsHint: "Facultatif. La recommandation ci-dessus suffit.",
  gainTitle: "Ce que tu gagnes",
  hereLabel: "Ici",
  thereLabel: "Là-bas",
  scoreOutOf: (score) => `${score} sur 100`,
  comparisonSpoken: (here, there, place, ratio) =>
    `Ici : ${here}. À ${place} : ${there}.` +
    (ratio ? ` Fond de ciel ${ratio} fois plus sombre.` : ""),
  distanceAside: (km) => `${km} km`,

  furtherAfield: "Pour aller plus loin",
  driveMinutes: (minutes) => `${minutes} min`,
  distanceOnly: (km) => `${km} km`,
  proofDarker: (ratio) => `Ciel ${ratio}× plus sombre qu'ici`,
  darkerShort: (ratio) => `${ratio}× plus sombre`,
  qualityProof: (sky, score) => `${sky} · ${score}/100`,
  conditionsLine: (weather, moon) => `${weather} · ${moon}`,
  roleTitles: {
    balanced: "Ton meilleur spot ce soir",
    local_escape: "Option proche",
    best_sky: "Ciel le plus sombre",
    local_setting: "Meilleur cadre local",
  },
  localSettingNote:
    "Le ciel régional est similaire. Ce lieu peut t'aider à t'éloigner des éclairages directs et à trouver une vue plus dégagée. Cherche sur place une zone ouverte.",
  stayGuidance:
    "Pour observer près de chez toi : un espace ouvert, loin des lampadaires, une large vue sur le ciel, un accès sûr et autorisé. Évite les forêts denses, car les arbres masquent l'essentiel du ciel.",
  worthBadges: { strong: "Ça vaut le trajet", fair: "Gain net" },
  stayAltNote:
    "Seulement si tu veux le ciel le plus sombre. Le déplacement n'est pas indispensable ce soir.",
  moonLabel: "Lune",
  moonNew: "Nouvelle Lune",
  moonFull: "Pleine Lune",
  moonOptimal: "Optimale",
  moonPercent: (p) => `${p} % éclairée`,
  moonSetAt: (time) => `Coucher ${time}`,
  moonRiseAt: (time) => `Lever ${time}`,
  bestWindowLine: (start, end) => `Meilleur créneau ${start}–${end}`,
  goThere: "Y aller",
  labelTrip: "Trajet",
  skyLabels: [
    "Très pollué",
    "Ciel urbain",
    "Ciel périurbain",
    "Ciel de campagne",
    "Ciel sombre",
    "Ciel très sombre",
    "Ciel exceptionnel",
  ],
  skyUnknown: "Qualité inconnue",
  cloudLabel: (p) => {
    if (p <= 10) return "Dégagé";
    if (p <= 30) return "Peu nuageux";
    if (p <= 60) return "Assez nuageux";
    return "Très nuageux";
  },
  tripValue: (km, minutes) =>
    minutes !== null ? `≈ ${minutes} min` : `${km} km`,
  darker: (ratio) => `≈ ${ratio}× plus sombre`,
  darkerSub: "que là où tu es",
  nearTown: (town) => `près de ${town}`,
  areaName: (town) => (town ? `Zone favorable près de ${town}` : "Zone favorable"),
  areaHint:
    "Zone estimée : Perseides identifie ici de bonnes conditions astronomiques, pas un lieu d'observation vérifié.",
  kindNames: {
    viewpoint: "Point de vue",
    picnic_site: "Aire de pique-nique",
    meadow: "Prairie",
    camp_site: "Aire de camping",
    open_area: "Espace ouvert",
    parking: "Parking",
  },
  noRecommendation: "Aucune amélioration nette trouvée autour de toi ce soir.",
  analyzedFooter: (count) => `${count} points analysés`,
  restart: "Recommencer",
  refreshConditions: "Actualiser les conditions",
  chooseAnotherPlace: "Choisir un autre lieu",
  tryAnotherLocation: "Tester un autre lieu",
  useMyLocation: "Utiliser ma position",
  locationFieldLabel: "Ville, adresse ou coordonnées GPS",
  locationPlaceholder: "Ex. Lille ou 50.63, 3.06",
  invalidCoordinates: "Coordonnées GPS invalides",
  placeNotFound: "Impossible de trouver ce lieu",
  analyzeHere: "Analyser ce lieu",
  cancel: "Annuler",
  myLocation: "Ma position",
  analyzingPlace: (label) => `Lieu analysé : ${label}`,
  tonightTitle: "Ce soir",
  bestWindowLabel: "Fenêtre favorable",
  peakLabel: "Meilleur moment",
  peakAround: (hour) => `vers ${hour}`,
  peakBetween: (start, end) => `entre ${start} et ${end}`,
  improvementRadiant:
    "Les Perséides seront mieux placées au fil de la nuit.",
  improvementConditions: (hour) => `Les conditions s'améliorent après ${hour}.`,
  improvementMixed: "Le meilleur moment arrive plus tard dans la nuit.",
  windowNow: "Tu es déjà dans une bonne fenêtre.",
  windowStartsAt: (hour) => `La fenêtre favorable commence vers ${hour}.`,
  windowUntil: (hour) => `Les conditions restent favorables jusqu'à ${hour}.`,
  windowPassed: "Le meilleur créneau de cette nuit est passé.",
  noNightTitle: "Pas de nuit assez sombre",
  noNightBody:
    "Le Soleil reste trop près de l'horizon cette nuit : le ciel ne devient jamais assez sombre pour de bonnes conditions d'observation.",

  whereToLookLabel: "Où regarder",
  cardinals: {
    N: "Nord",
    NE: "Nord-Est",
    E: "Est",
    SE: "Sud-Est",
    S: "Sud",
    SW: "Sud-Ouest",
    W: "Ouest",
    NW: "Nord-Ouest",
  },
  cardinalsFrom: {
    N: "du nord",
    NE: "du nord-est",
    E: "de l'est",
    SE: "du sud-est",
    S: "du sud",
    SW: "du sud-ouest",
    W: "de l'ouest",
    NW: "du nord-ouest",
  },
  compassLetters: { N: "N", E: "E", S: "S", W: "O" },
  lookAdvice:
    "Regarde largement, à mi-hauteur du ciel, du côté le plus sombre et le plus dégagé.",
  lookAnywhere: "Les Perséides peuvent apparaître partout dans le ciel.",
  radiantOrigin: (fromDirection, deg) =>
    `Elles semblent venir ${fromDirection}, à ${deg}° au-dessus de l'horizon.`,
  radiantBelowHorizon:
    "Le radiant reste sous l'horizon cette nuit depuis ta position.",
  darkAdaptHint:
    "Laisse tes yeux s'habituer à l'obscurité pendant une vingtaine de minutes.",
  safetyTitle: "Avant de partir",
  privacyLink: "Confidentialité & sécurité",
  withLovable: "avec",
  safetyNote:
    "Perseides estime les conditions à partir de données météo, astronomiques, cartographiques et de pollution lumineuse. L'accès, l'éclairage local, le terrain, la sécurité et les conditions réelles sur place ne sont pas garantis. Vérifie l'accès et respecte les propriétés privées.",
  wishCta: "Faire un vœu",
  skyCta: "Voir les vœux du monde",
  wishTitle: "Fais un vœu",
  wishPrompt: "Qu'aimerais-tu confier au ciel ?",
  wishPlaceholder: "Écris ton vœu…",
  wishMeta: (length, max) => `${length}/${max}`,
  wishNamePlaceholder: "Ton prénom",
  wishNeedWish: "Écris ton vœu pour continuer",
  wishNeedName: "Ajoute ton prénom pour continuer",
  wishPrivacy: "Ton prénom et ton vœu seront publics. Rien d'autre n'est demandé.",
  madeBy: "Réalisé par Yann",
  wishSend: "Confier mon vœu au ciel",
  wishSent: "Ton vœu a été confié au ciel.",
  skyListening: "Le ciel écoute…",
  skyEmpty: "Aucun vœu pour l'instant. Le premier peut être le vôtre.",
  soundLabel: "Son",
  soundOff: "OFF",
};

const en: Strings = {
  eventTitle: {
    upcoming: "The Perseids are on their way",
    rising: "The Perseids are back",
    peak: "The Perseids are at their peak",
    fading: "The peak has passed",
    ended: "The Perseids are drifting away. The sky goes on.",
  },
  eventBody: {
    upcoming: (debut, nuitDuMax) =>
      `They become active on ${debut}. Maximum expected ${nuitDuMax}.`,
    rising: (nuitDuMax, nuits) =>
      nuits === 1
        ? "Activity is building towards the maximum, expected tomorrow night."
        : `Activity is building towards the maximum, expected ${nuitDuMax}.`,
    peak: "Tonight is when they are at their most numerous.",
    fading: (fin) =>
      `They stay active until ${fin}, though their activity is fading.`,
    ended:
      "Other moments are worth looking up for. Perseides will keep pointing out the ones that really deserve the trip.",
  },
  wishesClosed: {
    title: "Wishes are closed for this year.",
    notYet: "Wishes will open again with the Perseids.",
    body: (annee) =>
      `The shooting stars have moved on, but the wishes given to the sky in ${annee} are still here.`,
    bodyNotYet: (annee) =>
      `In the meantime, the wishes given to the sky in ${annee} are still here.`,
    archiveCta: (annee) => `See the wishes from ${annee}`,
    comeBack: (annee) =>
      `Come back in August ${annee} to make a new one.`,
  },
  eventMeta: {
    upcoming:
      "The Perseids are on their way. Perseides will tell you where to go, and when to look up.",
    rising:
      "The Perseids are active. Find the darkest sky around you, and the best hours of the night.",
    peak: "The Perseids are at their peak. Find where to go tonight, and when to look up.",
    fading:
      "The peak has passed, the Perseids are still visible. Find the darkest sky around you.",
    ended: "The 2026 Perseids are over. The wishing sky stays open.",
  },
  cta: "Find my spot",
  statusLocating: "Finding you…",
  statusSequence: [
    "Reading the sky…",
    "Moving away from the lights…",
    "Scanning for the darkest zones…",
    "Finding where to take you…",
  ],
  deniedHint: "Without your location, enter a city to analyze its sky.",
  cityPlaceholder: "City",
  citySubmit: "Go",
  cityNotFound: "City not found. Try another spelling.",
  citySearchFailed: "City lookup failed. Please try again.",
  analysisFailed: "Sky analysis failed. Please try again in a moment.",
  aroundYouTitle: "Around you",
  aroundYouCompared: "The reachable areas around you have been compared.",
  darkestFoundLabel: "Darkest sky found",
  darkestAt: (place) => `near ${place}`,
  darkestFigures: (score, km, minutes) =>
    `${score}/100 · ${km} km · about ${minutes} min`,
  darkerNotWorth:
    "On our analysis, the gain does not justify the drive tonight.",
  seePlace: "See this place",
  stayStrongBody:
    "You already have very good conditions. Our analysis found no gain large enough to justify a trip.",
  decisionStayGood: "Stay right here tonight",
  decisionStayLimited: "Stay in your area",
  decisionBestChoice: "Your best call tonight",
  decisionWorthTrip: "Worth the drive",
  stayGoodBody:
    "Your sky is already good enough for the Perseids. Darker skies exist further out, but the gain does not justify the drive tonight.",
  stayLimitedBody: "Conditions are limited tonight, and no analyzed trip improves them enough to be worth it.",
  howItWorksLink: "How does Perseides choose this place?",
  howItWorksShort: "How it works",
  localCheckTitle: "Before driving out",
  localCheckAction:
    "First find an open spot with no streetlight in view: that is what lets your eyes adapt to the dark.",
  localCheckWhy:
    "The glow from nearby towns, though, carries for tens of kilometres. Only the drive leaves it behind.",
  moreOptions: "Other options",
  moreOptionsHint: "Optional. The recommendation above is enough.",
  gainTitle: "What you gain",
  hereLabel: "Here",
  thereLabel: "There",
  scoreOutOf: (score) => `${score} out of 100`,
  comparisonSpoken: (here, there, place, ratio) =>
    `Here: ${here}. At ${place}: ${there}.` +
    (ratio ? ` Sky background ${ratio} times darker.` : ""),
  distanceAside: (km) => `${km} km`,

  furtherAfield: "If you want to go further",
  driveMinutes: (minutes) => `${minutes} min`,
  distanceOnly: (km) => `${km} km`,
  proofDarker: (ratio) => `Sky ${ratio}× darker than here`,
  darkerShort: (ratio) => `${ratio}× darker`,
  qualityProof: (sky, score) => `${sky} · ${score}/100`,
  conditionsLine: (weather, moon) => `${weather} · ${moon}`,
  roleTitles: {
    balanced: "Your best spot tonight",
    local_escape: "Nearby option",
    best_sky: "Darkest sky",
    local_setting: "Better local setting",
  },
  localSettingNote:
    "Regional sky darkness is similar. This spot may help you get away from direct lighting and find a more open view. Look for an open area once there.",
  stayGuidance:
    "To observe near home: an open space, away from streetlights, a wide view of the sky, safe and permitted access. Avoid dense forest, as trees hide most of the sky.",
  worthBadges: { strong: "Worth the drive", fair: "Clear improvement" },
  stayAltNote:
    "Only if you want the darkest possible sky. The drive isn't necessary tonight.",
  moonLabel: "Moon",
  moonNew: "New Moon",
  moonFull: "Full Moon",
  moonOptimal: "Optimal",
  moonPercent: (p) => `${p}% lit`,
  moonSetAt: (time) => `Sets ${time}`,
  moonRiseAt: (time) => `Rises ${time}`,
  bestWindowLine: (start, end) => `Best window ${start}–${end}`,
  goThere: "Get directions",
  labelTrip: "Trip",
  skyLabels: [
    "Heavily polluted",
    "Urban sky",
    "Suburban sky",
    "Rural sky",
    "Dark sky",
    "Very dark sky",
    "Exceptional sky",
  ],
  skyUnknown: "Unknown quality",
  cloudLabel: (p) => {
    if (p <= 10) return "Clear";
    if (p <= 30) return "A few clouds";
    if (p <= 60) return "Fairly cloudy";
    return "Mostly cloudy";
  },
  tripValue: (km, minutes) =>
    minutes !== null ? `≈ ${minutes} min` : `${km} km`,
  darker: (ratio) => `≈ ${ratio}× darker sky`,
  darkerSub: "than where you are",
  nearTown: (town) => `near ${town}`,
  areaName: (town) => (town ? `Favorable area near ${town}` : "Favorable area"),
  areaHint: "Estimated area: Perseides found favorable astronomical conditions here, not a verified observing location.",
  kindNames: {
    viewpoint: "Viewpoint",
    picnic_site: "Picnic area",
    meadow: "Meadow",
    camp_site: "Campsite",
    open_area: "Open area",
    parking: "Parking area",
  },
  noRecommendation: "No clear improvement found around you tonight.",
  analyzedFooter: (count) => `${count} locations analyzed`,
  restart: "Start over",
  refreshConditions: "Refresh conditions",
  chooseAnotherPlace: "Choose another place",
  tryAnotherLocation: "Try another location",
  useMyLocation: "Use my location",
  locationFieldLabel: "City, address or GPS coordinates",
  locationPlaceholder: "e.g. London or 51.50, -0.12",
  invalidCoordinates: "Invalid GPS coordinates",
  placeNotFound: "We couldn't find this place",
  analyzeHere: "Analyze this place",
  cancel: "Cancel",
  myLocation: "My location",
  analyzingPlace: (label) => `Analyzing: ${label}`,
  tonightTitle: "Tonight",
  bestWindowLabel: "Good window",
  peakLabel: "Best moment",
  peakAround: (hour) => `around ${hour}`,
  peakBetween: (start, end) => `between ${start} and ${end}`,
  improvementRadiant: "The Perseids sit higher in the sky as the night goes on.",
  improvementConditions: (hour) => `Conditions improve after ${hour}.`,
  improvementMixed: "The best moment comes later in the night.",
  windowNow: "You are already in a good window.",
  windowStartsAt: (hour) => `The good window opens around ${hour}.`,
  windowUntil: (hour) => `Conditions stay good until ${hour}.`,
  windowPassed: "The best window of the night has passed.",
  noNightTitle: "No dark enough night",
  noNightBody:
    "The Sun stays too close to the horizon tonight: the sky never gets dark enough for good observing conditions.",

  whereToLookLabel: "Where to look",
  cardinals: {
    N: "North",
    NE: "North-East",
    E: "East",
    SE: "South-East",
    S: "South",
    SW: "South-West",
    W: "West",
    NW: "North-West",
  },
  cardinalsFrom: {
    N: "from the north",
    NE: "from the north-east",
    E: "from the east",
    SE: "from the south-east",
    S: "from the south",
    SW: "from the south-west",
    W: "from the west",
    NW: "from the north-west",
  },
  compassLetters: { N: "N", E: "E", S: "S", W: "W" },
  lookAdvice:
    "Look broadly, halfway up the sky, toward the darkest and most open part.",
  lookAnywhere: "Perseids can show up anywhere overhead.",
  radiantOrigin: (fromDirection, deg) =>
    `They seem to come ${fromDirection}, ${deg}° above the horizon.`,
  radiantBelowHorizon:
    "The radiant stays below the horizon tonight from your location.",
  darkAdaptHint:
    "Let your eyes adjust to the dark for about twenty minutes.",
  safetyTitle: "Before you go",
  privacyLink: "Privacy & safety",
  withLovable: "with",
  safetyNote:
    "Perseides estimates observing conditions using weather, astronomical, mapping and light-pollution data. Access, local lighting, terrain, safety and actual conditions are not guaranteed. Check access and respect private property.",
  wishCta: "Make a wish",
  skyCta: "See the world's wishes",
  wishTitle: "Make a wish",
  wishPrompt: "What would you like to entrust to the sky?",
  wishPlaceholder: "Write your wish…",
  wishMeta: (length, max) => `${length}/${max}`,
  wishNamePlaceholder: "Your first name",
  wishNeedWish: "Write your wish to continue",
  wishNeedName: "Add your first name to continue",
  wishPrivacy: "Your first name and wish will be public. Nothing else is asked.",
  madeBy: "Made by Yann",
  wishSend: "Send it to the sky",
  wishSent: "Your wish has been sent into the night.",
  skyListening: "The sky is listening…",
  skyEmpty: "No wishes yet. The first one could be yours.",
  soundLabel: "Sound",
  soundOff: "OFF",
};

export const STRINGS: Record<Lang, Strings> = { fr, en };
