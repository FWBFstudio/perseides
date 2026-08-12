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
  scoring: SpotScore;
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

export type RecommendationRole = "balanced" | "nearby" | "best_sky";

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
  /**
   * Rapport de luminance du fond de ciel vs position actuelle
   * (10^(0.4·Δmpsas)), présent uniquement si ≥ 1.5.
   */
  improvementRatio: number | null;
}

export interface CurrentPosition {
  quality: number;
  skyRank: number;
  light: LightPollutionSample;
  weather: NightWeather;
}

export interface RecommendResponse {
  decision: Decision;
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
