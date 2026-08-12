export interface Coordinates {
  lat: number;
  lon: number;
}

export interface Candidate extends Coordinates {
  /** Distance depuis la position utilisateur, en km (0 pour la position actuelle). */
  distanceKm: number;
  /** Direction cardinale depuis la position utilisateur (ex. « NE »), null pour la position actuelle. */
  bearing: string | null;
}

export interface LightPollutionSample {
  /** Ratio de luminosité artificielle / luminosité naturelle du ciel (0 = ciel pur). */
  ratio: number;
  /** Luminosité du ciel au zénith en mag/arcsec² (22 ≈ ciel pur, ~17.5 ≈ centre-ville). */
  mpsas: number;
}

export interface WeatherHour {
  /** Heure locale "YYYY-MM-DDTHH:MM". */
  time: string;
  cloudCover: number;
  precipitation: number;
}

export interface NightWeather {
  /** Couverture nuageuse moyenne (%) sur la fenêtre nocturne. */
  meanCloudCover: number;
  /** Précipitations cumulées (mm) sur la fenêtre nocturne. */
  totalPrecipitation: number;
}

export interface SpotScore {
  /** Qualité d'observation intrinsèque 0–100 (pollution lumineuse + météo, sans distance). */
  quality: number;
  lightScore: number;
  skyScore: number;
}

export interface SpotResult extends Candidate {
  light: LightPollutionSample;
  weather: NightWeather;
  /** Météo horaire de la fenêtre nocturne (usage interne, non sérialisé). */
  weatherHours: WeatherHour[];
  scoring: SpotScore;
  /** Meilleure fenêtre d'observation du lieu ("HH:MM" locales). */
  window: { start: string; end: string; wholeNight: boolean; peak: string };
}

/** Lieu réel (ou zone honnête) vers lequel envoyer l'utilisateur. */
export interface Destination extends Coordinates {
  /** Nom propre du lieu (OSM), null si le lieu n'a pas de nom ou zone. */
  name: string | null;
  /** Type de lieu : "viewpoint" | "picnic_site" | "parking" | "area". */
  kind: string;
  /** Commune la plus proche (Nominatim), si connue. */
  town: string | null;
  /** "poi" = lieu public identifié ; "area" = zone sans lieu garanti. */
  confidence: "poi" | "area";
  /** Ciel ré-échantillonné au lieu exact (garde-fou anti-dégradation). */
  mpsas: number | null;
}

export type RecommendationRole =
  | "balanced"
  | "local_escape"
  | "best_sky"
  | "local_setting";

export type MoonLevelPublic = "none" | "low" | "moderate" | "high";

export interface MoonInfo {
  /** Fraction illuminée 0–1. */
  illumination: number;
  riseLocal: string | null;
  setLocal: string | null;
  level: MoonLevelPublic;
  /** Nuit lunaire idéale (ex. Nouvelle Lune des Perséides 2026). */
  optimal: boolean;
}

/** Décision globale : se déplacer, ou rester sur place (STAY réel). */
export type Decision = "stay" | "move";

export interface Recommendation {
  role: RecommendationRole;
  destination: Destination;
  /** Distance à vol d'oiseau utilisateur → destination, en km. */
  distanceKm: number;
  /** Temps de conduite estimé (OSRM), null si indisponible. */
  drivingMinutes: number | null;
  weather: NightWeather;
  light: LightPollutionSample;
  /** Rang de qualité du ciel (0 pire → 6 meilleur, -1 inconnu). */
  skyRank: number;
  /** Qualité d'observation du lieu, 0–100. */
  quality: number;
  /** Valeur du trajet : "strong" = ça vaut clairement le trajet, "fair" = gain net. */
  worthiness: "strong" | "fair";
  /** Meilleure fenêtre d'observation du lieu ("HH:MM" locales). */
  window: { start: string; end: string; wholeNight: boolean };
  /**
   * Rapport de luminance du fond de ciel vs position actuelle
   * (10^(0.4·Δmpsas)), présent uniquement si ≥ 1.5.
   */
  improvementRatio: number | null;
  /**
   * Rôle "local_setting" uniquement : confiance dans le cadre local.
   * "high" = lieu ouvert (point de vue, prairie, aire) ; "medium" = parking.
   */
  settingConfidence?: "high" | "medium";
}

export interface CurrentPosition {
  quality: number;
  skyRank: number;
  light: LightPollutionSample;
  weather: NightWeather;
  window: { start: string; end: string; wholeNight: boolean };
}

/** Guidage d'observation de la pluie de météores pour la nuit analysée. */
export interface ShowerGuidance {
  /** Meilleur créneau et son pic ("HH:MM" locales). */
  window: { start: string; end: string; peak: string };
  /** Hauteur du radiant au pic du créneau, en degrés. */
  radiantAltitude: number;
  /** Point cardinal du radiant au pic. */
  radiantCardinal: string;
  /** Direction conseillée pour le regard (radiant gardé sur le côté). */
  viewingCardinal: string;
  /** Hauteur de regard conseillée, en degrés. */
  viewingAltitude: number;
  /** Le radiant reste-t-il sous l'horizon sur toute la fenêtre ? */
  belowHorizon: boolean;
  /** Le créneau est-il déjà commencé au moment de la requête ? */
  isNow: boolean;
}

export interface RecommendResponse {
  decision: Decision;
  moon: MoonInfo;
  shower: ShowerGuidance;
  current: CurrentPosition;
  /** decision "stay" : au plus 1 carte d'information (best_sky) ; "move" : 1–3 rôles distincts. */
  recommendations: Recommendation[];
  analyzedCount: number;
  nightWindow: { start: string; end: string };
  sources: {
    weather: string;
    lightPollution: string;
    places: string;
  };
}
