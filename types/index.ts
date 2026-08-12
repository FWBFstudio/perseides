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
  /** Score global 0–100. */
  score: number;
  lightScore: number;
  skyScore: number;
  distanceScore: number;
}

export interface SpotResult extends Candidate {
  light: LightPollutionSample;
  lightCategory: string;
  weather: NightWeather;
  scoring: SpotScore;
}

export interface RecommendResponse {
  current: SpotResult;
  best: SpotResult[];
  analyzedCount: number;
  nightWindow: { start: string; end: string };
  sources: {
    weather: string;
    lightPollution: string;
  };
}
