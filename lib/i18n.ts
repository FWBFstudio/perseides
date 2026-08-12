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
  roleTitles: { balanced: string; nearby: string; best_sky: string };
  worthBadges: { strong: string; fair: string };
  stayTitle: string;
  stayBodyExcellent: string;
  stayBodyLimited: string;
  stayAltNote: string;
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
    nearby: "Option proche",
    best_sky: "Ciel le plus sombre",
  },
  worthBadges: { strong: "Ça vaut le trajet", fair: "Gain net" },
  stayTitle: "Tu es déjà au bon endroit",
  stayBodyExcellent:
    "Ton ciel est très bon ce soir. Les spots analysés autour de toi n'apportent pas assez d'amélioration pour justifier le trajet.",
  stayBodyLimited:
    "Aucun spot autour de toi n'améliore assez les conditions pour justifier le trajet ce soir.",
  stayAltNote:
    "Seulement si tu veux le ciel le plus sombre — le déplacement n'est pas indispensable ce soir.",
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
    parking: "Parking",
  },
  currentTitle: "Ta position actuelle",
  currentLine: (score, sky, clouds) =>
    `${score}/100 · ${sky.toLowerCase()} · ${clouds} % de nuages`,
  noRecommendation: "Aucune amélioration nette trouvée autour de toi ce soir.",
  analyzedFooter: (count) => `${count} points analysés`,
  restart: "Recommencer",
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
    nearby: "Nearby option",
    best_sky: "Darkest sky",
  },
  worthBadges: { strong: "Worth the drive", fair: "Clear improvement" },
  stayTitle: "You're already in a great spot",
  stayBodyExcellent:
    "Your sky is very good tonight. The spots around you don't improve conditions enough to justify the drive.",
  stayBodyLimited:
    "No spot around you improves conditions enough to justify the drive tonight.",
  stayAltNote:
    "Only if you want the darkest possible sky — the drive isn't necessary tonight.",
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
    parking: "Parking area",
  },
  currentTitle: "Your current position",
  currentLine: (score, sky, clouds) =>
    `${score}/100 · ${sky.toLowerCase()} · ${clouds}% clouds`,
  noRecommendation: "No clear improvement found around you tonight.",
  analyzedFooter: (count) => `${count} locations analyzed`,
  restart: "Start over",
};

export const STRINGS: Record<Lang, Strings> = { fr, en };
