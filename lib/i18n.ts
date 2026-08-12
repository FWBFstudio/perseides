/**
 * Internationalisation minimale : FR si la langue préférée du navigateur est
 * française (fr ou fr-*), EN pour tout le monde d'autre. Pas de sélecteur.
 * Toutes les chaînes de l'interface passent par ce module — aucune condition
 * linguistique dispersée dans les composants.
 *
 * Règle permanente (futur Ciel des vœux) : l'interface suit FR/EN, mais le
 * texte d'un vœu reste toujours dans sa langue originale, sans traduction.
 */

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
  tagline: string;
  peakTonight: string;
  cta: string;
  statusLocating: string;
  statusSequence: string[];
  deniedHint: string;
  cityPlaceholder: string;
  citySubmit: string;
  cityNotFound: string;
  citySearchFailed: string;
  analysisFailed: string;
  roleTitles: {
    balanced: string;
    local_escape: string;
    best_sky: string;
    local_setting: string;
  };
  localSettingNote: string;
  stayGuidance: string;
  worthBadges: { strong: string; fair: string };
  stayTitle: string;
  stayBodyExcellent: string;
  stayBodyLimited: string;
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
  labelSky: string;
  labelWeather: string;
  labelTrip: string;
  skyLabels: string[]; // index = rang 0 (pire) → 6 (meilleur)
  skyUnknown: string;
  conditions: (score: number) => string;
  cloudLabel: (percent: number) => string;
  cloudDetail: (percent: number) => string;
  tripValue: (km: number, minutes: number | null) => string;
  darker: (ratio: string) => string;
  darkerSub: string;
  nearTown: (town: string) => string;
  areaName: (town: string | null) => string;
  areaHint: string;
  kindNames: Record<string, string>;
  currentTitle: string;
  currentLine: (score: number, sky: string, clouds: number) => string;
  noRecommendation: string;
  analyzedFooter: (count: number) => string;
  restart: string;
  safetyNote: string;
  wishCta: string;
  skyCta: string;
  wishTitle: string;
  wishPrompt: string;
  wishPlaceholder: string;
  wishMeta: (length: number, max: number) => string;
  wishNamePlaceholder: string;
  wishCityPlaceholder: string;
  wishOptional: string;
  wishPrivacy: string;
  wishSend: string;
  wishSent: string;
  skyListening: string;
  soundLabel: string;
  soundOff: string;
}

const fr: Strings = {
  tagline: "Trouve le meilleur endroit pour observer le ciel ce soir.",
  peakTonight: "Les Perséides atteignent leur maximum cette nuit",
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
  roleTitles: {
    balanced: "Ton meilleur spot ce soir",
    local_escape: "Option proche",
    best_sky: "Ciel le plus sombre",
    local_setting: "Meilleur cadre local",
  },
  localSettingNote:
    "Ciel régional similaire — ce lieu peut t'aider à t'éloigner des éclairages directs et à trouver une vue plus dégagée. Cherche sur place une zone ouverte.",
  stayGuidance:
    "Pour observer près de chez toi : un espace ouvert, loin des lampadaires, une large vue sur le ciel, un accès sûr et autorisé. Évite les forêts denses — les arbres masquent l'essentiel du ciel.",
  worthBadges: { strong: "Ça vaut le trajet", fair: "Gain net" },
  stayTitle: "Ton secteur offre déjà de bonnes conditions",
  stayBodyExcellent:
    "Le ciel de ton secteur est déjà bon ce soir. Aucun déplacement analysé n'apporte assez de bénéfice pour être recommandé — trouve simplement un endroit dégagé, loin des éclairages directs.",
  stayBodyLimited:
    "Aucun spot autour de toi n'améliore assez les conditions pour justifier le trajet ce soir.",
  stayAltNote:
    "Seulement si tu veux le ciel le plus sombre — le déplacement n'est pas indispensable ce soir.",
  moonLabel: "Lune",
  moonNew: "Nouvelle Lune",
  moonFull: "Pleine Lune",
  moonOptimal: "Optimale",
  moonPercent: (p) => `${p} % éclairée`,
  moonSetAt: (time) => `Coucher ${time}`,
  moonRiseAt: (time) => `Lever ${time}`,
  bestWindowLine: (start, end) => `Meilleur créneau ${start}–${end}`,
  goThere: "Y aller",
  labelSky: "Qualité du ciel",
  labelWeather: "Météo",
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
  conditions: (score) => {
    if (score >= 80) return "Excellentes conditions";
    if (score >= 65) return "Très bonnes conditions";
    if (score >= 50) return "Bonnes conditions";
    if (score >= 35) return "Conditions moyennes";
    return "Conditions difficiles";
  },
  cloudLabel: (p) => {
    if (p <= 10) return "Dégagé";
    if (p <= 30) return "Peu nuageux";
    if (p <= 60) return "Assez nuageux";
    return "Très nuageux";
  },
  cloudDetail: (p) => `${p} % de nuages`,
  tripValue: (km, minutes) =>
    minutes !== null ? `≈ ${minutes} min` : `${km} km`,
  darker: (ratio) => `≈ ${ratio}× plus sombre`,
  darkerSub: "que là où tu es",
  nearTown: (town) => `près de ${town}`,
  areaName: (town) => (town ? `Zone favorable près de ${town}` : "Zone favorable"),
  areaHint:
    "Zone estimée : repère un bord de route ou un chemin dégagé une fois sur place.",
  kindNames: {
    viewpoint: "Point de vue",
    picnic_site: "Aire de pique-nique",
    meadow: "Prairie",
    camp_site: "Aire de camping",
    open_area: "Espace ouvert",
    parking: "Parking",
  },
  currentTitle: "Ta position actuelle",
  currentLine: (score, sky, clouds) =>
    `${score}/100 · ${sky.toLowerCase()} · ${clouds} % de nuages`,
  noRecommendation: "Aucune amélioration nette trouvée autour de toi ce soir.",
  analyzedFooter: (count) => `${count} points analysés`,
  restart: "Recommencer",
  safetyNote:
    "Perseides estime des conditions astronomiques à partir de modèles. Éclairage réel, accessibilité, horaires et sécurité du lieu ne sont pas vérifiés — juge sur place.",
  wishCta: "Faire un vœu",
  skyCta: "Voir les vœux du monde",
  wishTitle: "Fais un vœu",
  wishPrompt: "Qu'aimerais-tu confier au ciel ?",
  wishPlaceholder: "Écris ton vœu…",
  wishMeta: (length, max) => `${length}/${max}`,
  wishNamePlaceholder: "Ton prénom",
  wishCityPlaceholder: "Ta ville",
  wishOptional: "Facultatif",
  wishPrivacy: "Ton vœu sera public. Prénom et ville restent facultatifs.",
  wishSend: "Confier mon vœu au ciel",
  wishSent: "Ton vœu a été confié au ciel.",
  skyListening: "Le ciel écoute…",
  soundLabel: "Son",
  soundOff: "OFF",
};

const en: Strings = {
  tagline: "Find the best place to watch the sky tonight.",
  peakTonight: "The Perseids peak tonight",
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
  roleTitles: {
    balanced: "Your best spot tonight",
    local_escape: "Nearby option",
    best_sky: "Darkest sky",
    local_setting: "Better local setting",
  },
  localSettingNote:
    "Similar regional sky darkness — this spot may help you get away from direct lighting and find a more open view. Look for an open area once there.",
  stayGuidance:
    "To observe near home: an open space, away from streetlights, a wide view of the sky, safe and permitted access. Avoid dense forest — trees hide most of the sky.",
  worthBadges: { strong: "Worth the drive", fair: "Clear improvement" },
  stayTitle: "Your area already has good conditions",
  stayBodyExcellent:
    "The sky in your area is already good tonight. No analyzed trip brings enough benefit to be recommended — just find an open spot away from direct lighting.",
  stayBodyLimited:
    "No spot around you improves conditions enough to justify the drive tonight.",
  stayAltNote:
    "Only if you want the darkest possible sky — the drive isn't necessary tonight.",
  moonLabel: "Moon",
  moonNew: "New Moon",
  moonFull: "Full Moon",
  moonOptimal: "Optimal",
  moonPercent: (p) => `${p}% lit`,
  moonSetAt: (time) => `Sets ${time}`,
  moonRiseAt: (time) => `Rises ${time}`,
  bestWindowLine: (start, end) => `Best window ${start}–${end}`,
  goThere: "Get directions",
  labelSky: "Sky quality",
  labelWeather: "Weather",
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
  conditions: (score) => {
    if (score >= 80) return "Excellent conditions";
    if (score >= 65) return "Very good conditions";
    if (score >= 50) return "Good conditions";
    if (score >= 35) return "Fair conditions";
    return "Poor conditions";
  },
  cloudLabel: (p) => {
    if (p <= 10) return "Clear";
    if (p <= 30) return "A few clouds";
    if (p <= 60) return "Fairly cloudy";
    return "Mostly cloudy";
  },
  cloudDetail: (p) => `${p}% cloud cover`,
  tripValue: (km, minutes) =>
    minutes !== null ? `≈ ${minutes} min` : `${km} km`,
  darker: (ratio) => `≈ ${ratio}× darker sky`,
  darkerSub: "than where you are",
  nearTown: (town) => `near ${town}`,
  areaName: (town) => (town ? `Favorable area near ${town}` : "Favorable area"),
  areaHint: "Estimated area — look for a roadside or open path once you're there.",
  kindNames: {
    viewpoint: "Viewpoint",
    picnic_site: "Picnic area",
    meadow: "Meadow",
    camp_site: "Campsite",
    open_area: "Open area",
    parking: "Parking area",
  },
  currentTitle: "Your current position",
  currentLine: (score, sky, clouds) =>
    `${score}/100 · ${sky.toLowerCase()} · ${clouds}% clouds`,
  noRecommendation: "No clear improvement found around you tonight.",
  analyzedFooter: (count) => `${count} locations analyzed`,
  restart: "Start over",
  safetyNote:
    "Perseides estimates astronomical conditions from models. Actual lighting, accessibility, opening hours and safety are not verified — use your judgment on site.",
  wishCta: "Make a wish",
  skyCta: "See the world's wishes",
  wishTitle: "Make a wish",
  wishPrompt: "What would you like to entrust to the sky?",
  wishPlaceholder: "Write your wish…",
  wishMeta: (length, max) => `${length}/${max}`,
  wishNamePlaceholder: "Your first name",
  wishCityPlaceholder: "Your city",
  wishOptional: "Optional",
  wishPrivacy: "Your wish will be public. Name and city are optional.",
  wishSend: "Send it to the sky",
  wishSent: "Your wish has been sent into the night.",
  skyListening: "The sky is listening…",
  soundLabel: "Sound",
  soundOff: "OFF",
};

export const STRINGS: Record<Lang, Strings> = { fr, en };
